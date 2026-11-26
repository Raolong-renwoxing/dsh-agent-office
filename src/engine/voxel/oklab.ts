/**
 * Perceptual Oklab color space math, material-specific lighting curves,
 * 1px specular bevel highlights, Sel-Out hue-adaptive creases, and 4x4 Bayer dithering.
 *
 * 100% Pure CPU — zero GPU / WebGL required.
 */

export type VoxelMaterialKind = 'matte' | 'wood' | 'metal' | 'ceramic' | 'foliage' | 'emissive';

export interface Oklab {
  readonly L: number;
  readonly a: number;
  readonly b: number;
}

export interface RgbTuple {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  const clamped = c <= 0 ? 0 : c >= 1 ? 1 : c;
  return clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

export function hexToRgb(hex: string): RgbTuple {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const to2 = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${to2(r)}${to2(g)}${to2(b)}`;
}

export function rgbToOklab(r8: number, g8: number, b8: number): Oklab {
  const r = srgbToLinear(r8 / 255);
  const g = srgbToLinear(g8 / 255);
  const b = srgbToLinear(b8 / 255);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  return {
    L: 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  };
}

export function oklabToRgb(L: number, a: number, b: number): RgbTuple {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

  return {
    r: Math.max(0, Math.min(255, Math.round(linearToSrgb(r) * 255))),
    g: Math.max(0, Math.min(255, Math.round(linearToSrgb(g) * 255))),
    b: Math.max(0, Math.min(255, Math.round(linearToSrgb(bl) * 255))),
  };
}

/** Pack RGBA into little-endian unsigned Uint32 (ABGR memory order for ImageData Uint32Array). */
export function packAbgr(r: number, g: number, b: number, a = 255): number {
  return (((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
}

export function hexToAbgr(hex: string, alpha = 255): number {
  const { r, g, b } = hexToRgb(hex);
  return packAbgr(r, g, b, alpha);
}

/**
 * 7-level quantized Oklab material shading ramp:
 *   0: deep AO crevice shadow (hue-shifted cooler in Oklab)
 *   1: mid shadow
 *   2: base diffuse
 *   3: lit face
 *   4: warm highlight
 *   5: backlit translucent glow (foliage/gems) OR metallic/ceramic sheen
 *   6: 1px specular bevel rim highlight (inspired by obelisk.js!)
 */
export interface OklabMaterialRamp {
  readonly levels: readonly [number, number, number, number, number, number, number];
  /** Smooth 12-step Oklab tonal gradient used in True 1080p Miniature Figurine Mode! */
  readonly figurineLevels: readonly number[];
  readonly kind: VoxelMaterialKind;
  readonly emissive: boolean;
  readonly translucent: boolean;
  /** Hue-adaptive Sel-Out crease color (darker + richer chroma in Oklab, never muddy grey!) */
  readonly creaseShade: number;
}

const rampCache = new Map<string, OklabMaterialRamp>();

export function buildOklabMaterialRamp(
  hex: string,
  theme: 'dark' | 'light',
  options?: { emissive?: boolean; translucent?: boolean; kind?: VoxelMaterialKind },
): OklabMaterialRamp {
  const emissive = Boolean(options?.emissive || options?.kind === 'emissive');
  const translucent = Boolean(options?.translucent || options?.kind === 'foliage');
  const kind: VoxelMaterialKind =
    options?.kind ?? (emissive ? 'emissive' : translucent ? 'foliage' : 'matte');

  const key = `${hex}:${theme}:${kind}:${emissive ? 1 : 0}:${translucent ? 1 : 0}`;
  const hit = rampCache.get(key);
  if (hit) return hit;

  const rgb = hexToRgb(hex);
  const lab = rgbToOklab(rgb.r, rgb.g, rgb.b);
  const isDark = theme === 'dark';

  const sample = (dL: number, da: number, db: number, chromaScale = 1): number => {
    const L = Math.max(0.05, Math.min(0.99, lab.L + dL));
    const a = lab.a * chromaScale + da;
    const b = lab.b * chromaScale + db;
    const out = oklabToRgb(L, a, b);
    return packAbgr(out.r, out.g, out.b, 255);
  };

  let levels: [number, number, number, number, number, number, number];
  if (emissive) {
    const base = packAbgr(rgb.r, rgb.g, rgb.b, 255);
    const bright = sample(0.08, 0.0, 0.015, 1.05);
    const hot = sample(0.16, 0.0, 0.02, 0.9);
    levels = [base, base, base, bright, bright, bright, hot];
  } else {
    const amb = isDark ? -0.032 : 0.018;
    const warmB = isDark ? 0.022 : 0.026;
    const coolB = isDark ? -0.026 : -0.018;
    const coolA = isDark ? 0.011 : 0.007;

    // Material-specific contrast & bevel sheen!
    const contrast = kind === 'metal' ? 1.24 : kind === 'ceramic' ? 1.1 : kind === 'wood' ? 1.08 : 1.0;
    const l0 = sample(-0.195 * contrast + amb, coolA, coolB, 0.96);
    const l1 = sample(-0.1 * contrast + amb, coolA * 0.5, coolB * 0.55, 1.0);
    const l2 = sample(0.0 + amb * 0.45, 0, 0, 1.02);
    const l3 = sample(0.075 * contrast + amb * 0.2, 0.003, warmB * 0.65, 1.05);
    const l4 = sample(0.145 * contrast, 0.005, warmB, 1.06);

    // Level 5: Backlit translucent emerald glow for foliage, crisp sky-reflection for ceramic/metal
    const l5 = translucent
      ? sample(0.17, -0.028, 0.06, 1.28)
      : kind === 'ceramic'
        ? sample(0.21, 0.0, 0.008, 0.72)
        : kind === 'metal'
          ? sample(0.24, -0.004, -0.012, 0.75)
          : sample(0.17, 0.004, warmB * 1.1, 1.05);

    // Level 6: obelisk.js-inspired 1px specular bevel rim highlight!
    const l6 =
      kind === 'ceramic' || kind === 'metal'
        ? sample(0.26, 0.0, 0.01, 0.58)
        : kind === 'wood'
          ? sample(0.19, 0.007, warmB * 1.35, 1.08)
          : translucent
            ? sample(0.21, -0.02, 0.055, 1.2)
            : sample(0.18, 0.004, warmB * 1.05, 1.02);

    levels = [l0, l1, l2, l3, l4, l5, l6];
  }

  // Smooth 12-step Oklab figurine ramp (deep AO shadow -> mid -> lit -> glossy ceramic/metal highlight!)
  const figurineLevels: number[] = new Array(12);
  if (emissive) {
    for (let i = 0; i < 12; i += 1) {
      const t = i / 11;
      figurineLevels[i] = sample(t * 0.14, 0, t * 0.018, 1.02 - t * 0.1);
    }
  } else {
    const amb = isDark ? -0.028 : 0.018;
    const warmB = isDark ? 0.022 : 0.026;
    const coolB = isDark ? -0.026 : -0.018;
    const coolA = isDark ? 0.011 : 0.007;
    const contrast = kind === 'metal' ? 1.24 : kind === 'ceramic' ? 1.12 : kind === 'wood' ? 1.08 : 1.0;

    for (let i = 0; i < 12; i += 1) {
      const t = i / 11; // 0 (deepest shadow) .. 1 (glossy specular peak)
      if (i === 11 && (kind === 'ceramic' || kind === 'metal')) {
        // Glossy porcelain / brushed metal specular catchlight
        figurineLevels[i] = sample(0.28, 0.0, 0.008, 0.45);
      } else if (i >= 10 && translucent) {
        // Luminous backlit jade translucency for Monstera foliage
        figurineLevels[i] = sample(0.19, -0.026, 0.06, 1.26);
      } else {
        const dL = (-0.21 + t * 0.4) * contrast + amb * (1 - t * 0.65);
        const da = t < 0.45 ? coolA * (1 - t / 0.45) : 0.004 * ((t - 0.45) / 0.55);
        const db = t < 0.45 ? coolB * (1 - t / 0.45) : warmB * ((t - 0.45) / 0.55);
        const cScale = kind === 'ceramic' && t > 0.8 ? 0.78 : 0.96 + t * 0.1;
        figurineLevels[i] = sample(dL, da, db, cScale);
      }
    }
  }

  // Sel-Out hue-adaptive crease: deep lightness + slightly boosted chroma + subtle cool shift!
  // Keeps white ceramic crisp slate-lavender, green foliage deep jade, wood rich espresso!
  const creaseShade = emissive
    ? sample(-0.08, 0, 0, 0.95)
    : sample(-0.26 + (isDark ? -0.025 : 0.01), 0.009, -0.02, lab.L > 0.78 ? 1.15 : 1.12);

  const ramp: OklabMaterialRamp = { levels, figurineLevels, kind, emissive, translucent, creaseShade };
  rampCache.set(key, ramp);
  return ramp;
}

export const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

/**
 * Blend a packed ABGR pixel toward a warm/colored point-light tint with 4x4 Bayer
 * ordered pixel-art dithering so floor lantern pools & sunbeams fade organically!
 */
export function addLightTintAbgr(
  dst: number,
  lightR: number,
  lightG: number,
  lightB: number,
  strength: number,
  px = 0,
  py = 0,
): number {
  if (strength <= 0.01) return dst;
  const dither = (BAYER_4X4[((py & 3) << 2) | (px & 3)] / 16 - 0.5) * 0.16;
  const bands = 7;
  const q = Math.max(0, Math.min(1, Math.round((strength + dither) * bands) / bands));
  if (q <= 0) return dst;
  const r = dst & 255;
  const g = (dst >> 8) & 255;
  const b = (dst >> 16) & 255;
  const a = (dst >>> 24) & 255;
  const nr = Math.min(255, Math.round(r + lightR * q));
  const ng = Math.min(255, Math.round(g + lightG * q));
  const nb = Math.min(255, Math.round(b + lightB * q));
  return ((a << 24) | (nb << 16) | (ng << 8) | nr) >>> 0;
}

/** Darken a packed ABGR pixel cleanly with optional cool indigo shadow shift. */
export function darkenAbgr(src: number, factor: number, coolShift = 0): number {
  const r = Math.max(0, Math.round((src & 255) * factor));
  const g = Math.max(0, Math.round(((src >> 8) & 255) * factor));
  const b = Math.min(255, Math.max(0, Math.round(((src >> 16) & 255) * factor + coolShift)));
  const a = (src >>> 24) & 255;
  return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

/**
 * Hue-preserving Sel-Out crease darkening in fast integer space:
 * darkens luminance while preserving chromatic saturation (avoids muddy grey creases).
 */
export function selOutCreaseAbgr(src: number): number {
  const r = src & 255;
  const g = (src >> 8) & 255;
  const b = (src >> 16) & 255;
  const a = (src >>> 24) & 255;
  const maxC = Math.max(r, g, b, 1);
  // Darken gently toward the dominant hue + a whisper of cool twilight indigo
  const nr = Math.max(0, Math.round((r * 0.56 * (0.85 + 0.25 * (r / maxC)))));
  const ng = Math.max(0, Math.round((g * 0.54 * (0.85 + 0.25 * (g / maxC)))));
  const nb = Math.min(255, Math.max(0, Math.round((b * 0.6 * (0.85 + 0.25 * (b / maxC))) + 9)));
  return ((a << 24) | (nb << 16) | (ng << 8) | nr) >>> 0;
}
