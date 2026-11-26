/**
 * Silicon Valley AI Agent Studio — Ultra-HD 3D Miniature Figurine Asset Library + `.vox` Hero Assets.
 *
 * Sculpted for True 1080p Pure-CPU Miniature 3D Figurine Rendering (`renderScale = 2` with
 * 26-neighbor smoothed 3×3×3 normals, 12-band Oklab gradients, and Blinn-Phong ceramic/metal sheen):
 *   - 5 Silicon Valley Tech Engineer Outfits (Hoodie/Vest, Studio Headphones, AR Glasses, Tech Cap, Headband)
 *   - Motorized Standing Studio Desks, Oak/Steel Repo Credenzas, Liquid-Cooled Compute/CI Pods,
 *     Holographic API Cloud Hubs, Satellite Web Uplinks, Glass Launch Pods, Biometric Turnstile,
 *     Aluminum Context Compressor, La Marzocco Espresso Bar, Blinking Server Rack
 *   - NEW Silicon Valley Studio Amenities:
 *       • Motorized Smart Treadmill (`跑步机`)
 *       • Olympic Power Cage & Bench Press with Red/Blue Bumper Plates (`杠铃卧推架`)
 *       • 3-Tier Dumbbell Rack & Kettlebell (`哑铃架`)
 *       • Pro Tempered-Glass Basketball Hoop Stanchion (`钢化玻璃篮球架`) + 3D Basketball (`篮球`)
 *   - Native MagicaVoxel `.vox` Heroes: 34×30×42 Ceramic Lucky Cat (`招财猫`) & 36×36×44 Monstera (`龟背竹`)
 */
import type { LiveBackgroundJob } from '../../shared/types.ts';
import { ROLE_COSTUMES } from '../pixel/palette.ts';
import type { CharacterPose } from '../pixel/sprites.ts';
import { loadBuiltinVox } from './builtin-vox.ts';
import { projectVoxelVolume, VoxelVolume, type VoxelSpriteStamp } from './rasterizer.ts';

export type VoxelPropKind = 'scroll' | 'coffeeCup' | 'warrant' | 'paperBall' | 'drone';

const YAW_STEPS = 48; // 7.5° steps for silky 360° rotation

export function quantizeYawStep(rad: number): number {
  const twoPi = Math.PI * 2;
  const norm = ((rad % twoPi) + twoPi) % twoPi;
  return Math.round((norm / twoPi) * YAW_STEPS) % YAW_STEPS;
}

export function stepToRad(step: number): number {
  return (step / YAW_STEPS) * Math.PI * 2;
}

export function quantizePitchStep(pitch: number): number {
  return Math.round(pitch * 24);
}

/**
 * 1. Silicon Valley Tech Engineer Figurine (`30 × 30 × 46`, facing +Y front).
 */
export function buildCharacterVolume(roleIndex: number, pose: CharacterPose, frame: number): VoxelVolume {
  const v = new VoxelVolume(30, 30, 46);
  const c = ROLE_COSTUMES[Math.abs(roleIndex) % ROLE_COSTUMES.length];
  const f = Math.abs(frame) % 4;
  const r = Math.abs(roleIndex) % 5;

  const skin = v.mat(c.skin, { kind: 'matte' });
  const skinShade = v.mat(c.skinShadow, { kind: 'matte' });
  const hair = v.mat(c.hairMain, { kind: 'matte' });
  const hairDark = v.mat(c.hairDark, { kind: 'matte' });
  const hairLight = v.mat(c.hairLight, { kind: 'ceramic' });
  const eyeWhite = v.mat('#ffffff', { kind: 'emissive', emissive: true });
  const eyeIris = v.mat(c.eyeColor, { kind: 'ceramic' });
  const eyePupil = v.mat('#111827', { kind: 'ceramic' });
  const blush = v.mat('#f48fb1', { kind: 'matte' });
  const outfit = v.mat(c.outfitMain, { kind: 'matte' });
  const outfitDeep = v.mat(c.outfitDeep, { kind: 'matte' });
  const outfitLight = v.mat(c.outfitLight, { kind: 'matte' });
  const pants = v.mat(c.pants, { kind: 'matte' });
  const sneaker = v.mat(c.shoes, { kind: 'ceramic' });
  const sole = v.mat('#f8fafc', { kind: 'ceramic' });
  const accMain = v.mat(c.hatMain, { kind: r === 0 || r === 1 || r === 4 ? 'metal' : 'ceramic' });
  const accDark = v.mat(c.hatDark, { kind: 'metal' });
  const accTrim = v.mat(c.hatTrim, {
    kind: r === 0 || r === 1 ? 'emissive' : 'metal',
    emissive: r === 0 || r === 1,
  });
  const lanyard = v.mat('#38bdf8', { kind: 'ceramic' });
  const badge = v.mat('#f8fafc', { kind: 'ceramic' });
  const shirtInner = v.mat('#f1f5f9', { kind: 'matte' });

  const bob =
    pose === 'walk'
      ? f === 1 || f === 3
        ? 2
        : 0
      : pose === 'cheer'
        ? f % 2 === 0
          ? 3
          : 0
        : pose === 'work'
          ? f % 2 === 0
            ? 0
            : 1
          : 0;

  const legSwing = pose === 'walk' ? (f === 1 ? 4 : f === 3 ? -4 : 0) : 0;
  const armSwing = pose === 'walk' ? -legSwing : 0;
  const zOff = bob;

  // ---- Crisp Sneakers + Tailored Chinos/Joggers (z: 0..11) ----
  const lLegY = 14 + legSwing;
  const rLegY = 14 - legSwing;
  v.fillBox(8, lLegY - 2, 0, 5, 7, 1, sole);
  v.fillBox(17, rLegY - 2, 0, 5, 7, 1, sole);
  v.fillBox(8, lLegY - 2, 1, 5, 7, 2, sneaker);
  v.fillBox(17, rLegY - 2, 1, 5, 7, 2, sneaker);
  v.fillBox(9, lLegY - 1, 3, 4, 4, 8 + zOff, pants);
  v.fillBox(17, rLegY - 1, 3, 4, 4, 8 + zOff, pants);

  // ---- Silicon Valley Hoodie / Patagonia Tech Vest + Studio Badge Lanyard (z: 11..23) ----
  const tz = 11 + zOff;
  v.fillBox(8, 10, tz, 14, 10, 12, outfit);
  // Crisp white crewneck / hoodie tee underneath & zipper line on front (+Y = 19..20)
  v.fillBox(12, 19, tz + 3, 6, 2, 8, r === 0 ? shirtInner : outfitLight);
  v.fillBox(14, 20, tz + 3, 2, 1, 7, outfitDeep);
  // Modern Silicon Valley Studio ID Badge on lanyard
  v.fillBox(11, 20, tz + 6, 1, 1, 5, lanyard);
  v.fillBox(10, 20, tz + 3, 3, 1, 3, badge);
  // Hoodie collar / back hood bulge (-Y = 8..9)
  v.fillBox(10, 8, tz + 9, 10, 3, 3, outfitDeep);
  // Waist hem
  v.fillBox(8, 10, tz, 14, 10, 2, outfitDeep);
  // Tech Lead (r === 0) subtle sleek quilted vest ribs
  if (r === 0) {
    v.fillBox(8, 10, tz + 5, 14, 10, 1, outfitDeep);
    v.fillBox(8, 10, tz + 8, 14, 10, 1, outfitDeep);
  }

  // ---- Articulated 3D Arms with Cuffs & Hands ----
  if (pose === 'carry' || pose === 'cheer') {
    v.fillBox(4, 13, tz + 8, 4, 5, 10, outfit);
    v.fillBox(22, 13, tz + 8, 4, 5, 10, outfit);
    v.fillBox(4, 13, tz + 17, 4, 5, 1, outfitLight);
    v.fillBox(22, 13, tz + 17, 4, 5, 1, outfitLight);
    v.fillBox(5, 14, tz + 18, 3, 3, 3, skin);
    v.fillBox(22, 14, tz + 18, 3, 3, 3, skin);
  } else if (pose === 'work') {
    const lift = f % 2 === 0 ? 2 : 0;
    v.fillBox(4, 14, tz + 7, 4, 8, 4, outfit);
    v.fillBox(4, 21, tz + 7 + lift, 3, 3, 3, skin);
    v.fillBox(22, 14, tz + 7 + (2 - lift), 4, 8, 4, outfit);
    v.fillBox(23, 21, tz + 7 + (2 - lift), 3, 3, 3, skin);
  } else {
    v.fillBox(4, 13 + armSwing, tz + 3, 4, 5, 9, outfit);
    v.fillBox(4, 13 + armSwing, tz + 3, 4, 5, 1, outfitLight);
    v.fillBox(5, 14 + armSwing, tz + 1, 3, 3, 2, skin);
    v.fillBox(22, 13 - armSwing, tz + 3, 4, 5, 9, outfit);
    v.fillBox(22, 13 - armSwing, tz + 3, 4, 5, 1, outfitLight);
    v.fillBox(22, 14 - armSwing, tz + 1, 3, 3, 2, skin);
  }

  // ---- Ultra-HD Expressive Chibi Figurine Head (z: 23..35) ----
  const hz = tz + 12;
  v.fillBox(7, 8, hz, 16, 13, 11, skin);
  v.fillBox(8, 7, hz + 1, 14, 15, 9, skin);
  v.fillBox(8, 20, hz, 14, 2, 1, skinShade);

  if (pose === 'sleep') {
    v.fillBox(9, 21, hz + 4, 4, 1, 1, hairDark);
    v.fillBox(17, 21, hz + 4, 4, 1, 1, hairDark);
  } else {
    v.fillBox(9, 21, hz + 4, 3, 1, 3, eyeIris);
    v.set(10, 21, hz + 5, eyePupil);
    v.set(9, 21, hz + 6, eyeWhite);
    v.fillBox(9, 21, hz + 8, 3, 1, 1, hairDark);

    v.fillBox(18, 21, hz + 4, 3, 1, 3, eyeIris);
    v.set(19, 21, hz + 5, eyePupil);
    v.set(20, 21, hz + 6, eyeWhite);
    v.fillBox(18, 21, hz + 8, 3, 1, 1, hairDark);

    v.fillBox(8, 21, hz + 2, 3, 1, 2, blush);
    v.fillBox(19, 21, hz + 2, 3, 1, 2, blush);
  }

  // Sculpted Modern Layered Hair
  v.fillBox(7, 7, hz + 1, 16, 4, 10, hair);
  v.fillBox(5, 8, hz + 3, 3, 11, 8, hair);
  v.fillBox(22, 8, hz + 3, 3, 11, 8, hair);
  v.fillBox(7, 8, hz + 10, 16, 13, 3, hair);
  v.fillBox(8, 19, hz + 9, 14, 3, 3, hair);
  v.fillBox(10, 21, hz + 8, 3, 1, 2, hair);
  v.fillBox(16, 21, hz + 8, 4, 1, 2, hair);
  v.fillBox(9, 12, hz + 12, 12, 5, 1, hairLight);

  // ---- Authentic Silicon Valley Tech Accessories (ZERO medieval hats!) ----
  if (r === 0) {
    // Tech Lead: Sleek Over-Ear Studio Headphones (Obsidian band + Gold/LED cups)
    v.fillBox(4, 13, hz + 11, 22, 4, 2, accDark);
    v.fillBox(3, 11, hz + 3, 3, 7, 8, accMain);
    v.fillBox(24, 11, hz + 3, 3, 7, 8, accMain);
    v.fillBox(2, 12, hz + 4, 2, 5, 6, accTrim);
    v.fillBox(26, 12, hz + 4, 2, 5, 6, accTrim);
  } else if (r === 1) {
    // Architect: Sleek Silver AR Smart Glasses with glowing cyan HUD bridge
    v.fillBox(8, 22, hz + 4, 5, 1, 3, accMain);
    v.fillBox(17, 22, hz + 4, 5, 1, 3, accMain);
    v.fillBox(9, 22, hz + 5, 3, 1, 1, accTrim);
    v.fillBox(18, 22, hz + 5, 3, 1, 1, accTrim);
    v.fillBox(13, 22, hz + 5, 4, 1, 1, accMain);
    v.fillBox(6, 14, hz + 6, 2, 8, 1, accDark);
    v.fillBox(22, 14, hz + 6, 2, 8, 1, accDark);
    // Stylish voluminous top hair tuft
    v.fillBox(9, 11, hz + 13, 12, 7, 2, hair);
  } else if (r === 2) {
    // Security Researcher: Sleek Charcoal Tech Baseball Cap with forward brim & emerald badge
    v.fillBox(6, 8, hz + 10, 18, 14, 4, accMain);
    v.fillBox(8, 10, hz + 14, 14, 10, 2, accDark);
    v.fillBox(7, 21, hz + 10, 16, 4, 2, accDark); // curved cap visor!
    v.fillBox(13, 22, hz + 12, 4, 1, 2, accTrim); // front cap logo
  } else if (r === 3) {
    // Infra/CI Engineer: Crisp Athletic Headband + White AirPods Max (ready for CI & basketball!)
    v.fillBox(6, 8, hz + 9, 18, 14, 2, accMain);
    v.fillBox(13, 22, hz + 9, 4, 1, 2, accTrim);
    v.fillBox(3, 12, hz + 4, 3, 5, 6, accMain);
    v.fillBox(24, 12, hz + 4, 3, 5, 6, accMain);
    v.fillBox(9, 10, hz + 12, 12, 8, 2, hair);
  } else {
    // AI Researcher: Sleek Round Glasses + Wireless Earbuds
    v.fillBox(8, 22, hz + 4, 5, 1, 3, accDark);
    v.fillBox(17, 22, hz + 4, 5, 1, 3, accDark);
    v.fillBox(13, 22, hz + 5, 4, 1, 1, accDark);
    v.fillBox(4, 14, hz + 4, 2, 2, 3, accTrim);
    v.fillBox(24, 14, hz + 4, 2, 2, 3, accTrim);
    v.fillBox(8, 10, hz + 12, 14, 9, 2, hair);
  }

  return v;
}

/**
 * 2. Ultra-HD Perforated Monstera Plant — loaded straight from `assets/vox/monstera-hero.vox` (36×36×44)!
 */
export function buildMonsteraVolume(swayFrame: number): VoxelVolume {
  return loadBuiltinVox(swayFrame % 2 === 1 ? 'monstera-hero-sway' : 'monstera-hero');
}

/**
 * 3. Ultra-HD Ceramic Chinese Lucky Cat (招财猫) — loaded straight from `assets/vox/lucky-cat.vox` (34×30×42)!
 */
export function buildLuckyCatVolume(waveUp: boolean): VoxelVolume {
  return loadBuiltinVox(waveUp ? 'lucky-cat-wave' : 'lucky-cat');
}

/**
 * 4. Silicon Valley Motorized Standing Studio Desk (`68 × 40 × 42`, facing +Y front).
 * Light Scandinavian oak top, matte black T-frame electric legs, Apple Pro Display XDR +
 * dual vertical wing code displays, Studio Monitor speakers, Mac Studio, RGB keyboard & pour-over mug!
 */
export function buildCortexDeskVolume(active: boolean, err: boolean, animFrame: number): VoxelVolume {
  const v = new VoxelVolume(68, 40, 42);
  const oak = v.mat('#cfa274', { kind: 'wood' });
  const oakEdge = v.mat('#b58555', { kind: 'wood' });
  const steelBlack = v.mat('#1e2430', { kind: 'metal' });
  const aluminum = v.mat('#cbd5e1', { kind: 'metal' });
  const aluDark = v.mat('#64748b', { kind: 'metal' });
  const speakerCone = v.mat('#f59e0b', { kind: 'ceramic' });
  const screenGlow = v.mat(
    err ? '#fb7185' : active ? (animFrame % 2 === 0 ? '#38bdf8' : '#34d399') : '#1e3a5f',
    { kind: active || err ? 'emissive' : 'ceramic', emissive: active || err },
  );
  const codeA = v.mat(err ? '#fecdd3' : '#e0f2fe', { kind: 'emissive', emissive: active || err });
  const codeB = v.mat(err ? '#fda4af' : '#fde047', { kind: 'emissive', emissive: active || err });
  const lightBar = v.mat('#fef9c3', { kind: 'emissive', emissive: true });
  const mug = v.mat('#f8fafc', { kind: 'ceramic' });
  const coffee = v.mat('#451a03', { kind: 'ceramic' });
  const pad = v.mat('#111827', { kind: 'matte' });

  // Motorized Matte-Black Standing Desk Dual T-Legs + Horizontal Cable Tray (z: 0..17)
  v.fillBox(6, 7, 0, 5, 24, 2, steelBlack);
  v.fillBox(57, 7, 0, 5, 24, 2, steelBlack);
  v.fillBox(7, 15, 2, 4, 6, 15, steelBlack);
  v.fillBox(57, 15, 2, 4, 6, 15, steelBlack);
  v.fillBox(11, 12, 13, 46, 5, 3, steelBlack); // under-desk cable management tray

  // Thick Natural Light Oak Slab Desktop (z: 17..20)
  v.fillBox(1, 4, 17, 66, 31, 2, oakEdge);
  v.fillBox(1, 4, 19, 66, 31, 1, oak);

  // Silver Aluminum Monitor Stands + Pro Display XDR Ultra-Wide + Dual Vertical Wing Monitors
  v.fillBox(31, 10, 20, 6, 5, 4, aluminum);
  v.fillBox(15, 13, 20, 4, 4, 4, aluDark);
  v.fillBox(49, 13, 20, 4, 4, 4, aluDark);

  // Center Apple Pro Display XDR + Top Monitor Lightbar
  v.fillBox(21, 9, 23, 26, 3, 15, steelBlack);
  v.fillBox(21, 8, 23, 26, 1, 15, aluminum); // sleek silver aluminum back!
  v.fillBox(22, 12, 24, 24, 1, 13, screenGlow);
  v.fillBox(25, 11, 38, 18, 2, 1, steelBlack);
  v.fillBox(26, 12, 37, 16, 1, 1, lightBar);
  const shift = animFrame % 3;
  v.fillBox(24, 12, 34 - shift, 13, 1, 1, codeA);
  v.fillBox(24, 12, 31, 18, 1, 1, codeB);
  v.fillBox(24, 12, 28, 11, 1, 1, codeA);
  v.fillBox(24, 12, 26, 15, 1, 1, codeA);

  // Left & Right Vertical Coding Wing Displays
  v.fillBox(11, 12, 22, 9, 3, 16, steelBlack);
  v.fillBox(12, 15, 23, 7, 1, 14, screenGlow);
  v.fillBox(13, 15, 33, 5, 1, 1, codeA);
  v.fillBox(13, 15, 30, 4, 1, 1, codeB);
  v.fillBox(13, 15, 27, 5, 1, 1, codeA);

  v.fillBox(48, 12, 22, 9, 3, 16, steelBlack);
  v.fillBox(49, 15, 23, 7, 1, 14, screenGlow);
  v.fillBox(50, 15, 33, 5, 1, 1, codeA);
  v.fillBox(50, 15, 30, 4, 1, 1, codeB);
  v.fillBox(50, 15, 27, 5, 1, 1, codeA);

  // Pair of Studio Monitor Speakers on Desk Edges
  v.fillBox(2, 10, 20, 7, 8, 11, steelBlack);
  v.fillBox(4, 18, 22, 3, 1, 3, speakerCone);
  v.fillBox(59, 10, 20, 7, 8, 11, steelBlack);
  v.fillBox(61, 18, 22, 3, 1, 3, speakerCone);

  // Felt Desk Mat + Mechanical Keyboard + Mouse + Aluminum Mac Studio + Pour-Over Mug
  v.fillBox(20, 21, 20, 30, 10, 1, pad);
  v.fillBox(22, 23, 21, 20, 6, 1, aluminum);
  v.fillBox(23, 24, 22, 18, 4, 1, active ? codeA : steelBlack);
  v.fillBox(45, 24, 21, 3, 5, 1, aluminum);
  v.fillBox(5, 23, 20, 8, 8, 4, aluminum); // Mac Studio aluminum cube!
  v.fillBox(57, 24, 20, 5, 5, 5, mug);
  v.fillBox(58, 25, 24, 3, 3, 1, coffee);
  return v;
}

/**
 * 5. Modern Silicon Valley Subagent Standing Pod Desk (`40 × 28 × 34`, facing +Y front).
 */
export function buildSubDeskVolume(active: boolean, animFrame: number): VoxelVolume {
  const v = new VoxelVolume(40, 28, 34);
  const oak = v.mat('#d2a87c', { kind: 'wood' });
  const steel = v.mat('#1e2430', { kind: 'metal' });
  const alu = v.mat('#cbd5e1', { kind: 'metal' });
  const screen = v.mat(active ? (animFrame % 2 === 0 ? '#34d399' : '#38bdf8') : '#1e3a5f', {
    kind: active ? 'emissive' : 'ceramic',
    emissive: active,
  });
  const code = v.mat('#e0f2fe', { kind: 'emissive', emissive: active });
  const leaf = v.mat('#10b981', { kind: 'foliage', translucent: true });
  const pot = v.mat('#f8fafc', { kind: 'ceramic' });

  // Matte-black standing legs + oak slab desktop
  v.fillBox(4, 6, 0, 3, 16, 2, steel);
  v.fillBox(33, 6, 0, 3, 16, 2, steel);
  v.fillBox(4, 11, 2, 3, 5, 14, steel);
  v.fillBox(33, 11, 2, 3, 5, 14, steel);
  v.fillBox(1, 3, 16, 38, 22, 3, oak);

  // Ultrawide Apple monitor + silver MacBook Pro on side
  v.fillBox(18, 9, 19, 4, 3, 3, alu);
  v.fillBox(10, 7, 21, 20, 2, 12, steel);
  v.fillBox(10, 6, 21, 20, 1, 12, alu);
  v.fillBox(11, 9, 22, 18, 1, 10, screen);
  v.fillBox(13, 9, 29, 10, 1, 1, code);
  v.fillBox(13, 9, 26, 12, 1, 1, code);
  v.fillBox(13, 17, 19, 14, 5, 1, alu);
  // Open MacBook Pro on left
  v.fillBox(2, 14, 19, 7, 6, 1, alu);
  v.fillBox(2, 14, 20, 7, 1, 5, screen);
  // Mini ceramic succulent on right
  v.fillBox(32, 14, 19, 4, 4, 3, pot);
  v.fillBox(33, 15, 22, 2, 2, 3, leaf);
  return v;
}

/**
 * 6. Modern Oak & Matte-Black Tech Credenza / Code Repo Shelf (`40 × 22 × 48`, facing +Y front).
 */
export function buildBookshelfVolume(heat: number, active: boolean): VoxelVolume {
  const v = new VoxelVolume(40, 22, 48);
  const frame = v.mat('#1e2430', { kind: 'metal' });
  const oak = v.mat('#cca070', { kind: 'wood' });
  const alu = v.mat('#cbd5e1', { kind: 'metal' });
  const ledStrip = v.mat(active ? '#38bdf8' : heat > 0.5 ? '#fb923c' : '#64748b', {
    kind: active || heat > 0.5 ? 'emissive' : 'metal',
    emissive: active || heat > 0.5,
  });
  const binders = [
    v.mat('#0ea5e9', { kind: 'ceramic' }),
    v.mat('#6366f1', { kind: 'ceramic' }),
    v.mat('#10b981', { kind: 'ceramic' }),
    v.mat('#f59e0b', { kind: 'ceramic' }),
    v.mat('#f8fafc', { kind: 'ceramic' }),
    v.mat('#334155', { kind: 'matte' }),
  ];

  // Industrial matte-black steel open frame + warm oak shelving
  v.fillBox(2, 2, 0, 2, 18, 46, frame);
  v.fillBox(36, 2, 0, 2, 18, 46, frame);
  v.fillBox(2, 2, 0, 36, 2, 46, frame);
  v.fillBox(1, 1, 44, 38, 20, 2, oak);

  for (const sz of [2, 13, 24, 35]) {
    v.fillBox(4, 3, sz, 32, 16, 2, oak);
  }

  // Bottom shelf: Silver NAS & Mac mini local cluster boxes!
  v.fillBox(6, 5, 4, 12, 12, 6, alu);
  v.fillBox(7, 17, 7, 3, 1, 1, ledStrip);
  v.fillBox(21, 5, 4, 12, 12, 6, alu);
  v.fillBox(22, 17, 7, 3, 1, 1, ledStrip);

  // Upper 3 shelves: Clean Silicon Valley tech manuals & architecture binders
  for (const [row, sz] of [
    [1, 15],
    [2, 26],
    [3, 37],
  ] as const) {
    for (let bx = 5; bx <= 32; bx += 3) {
      if ((bx + row * 5) % 13 === 0) continue;
      const col = binders[(bx * 3 + row * 7) % binders.length];
      const bh = 6 + ((bx + row) % 2);
      v.fillBox(bx, 6, sz, 2, 11, bh, col);
    }
  }

  // Sleek linear LED indicator bar on top edge
  v.fillBox(6, 18, 46, 28, 2, 2, ledStrip);
  return v;
}

/**
 * 7. Silicon Valley Liquid-Cooled GPU / CI Compute Pod (`46 × 34 × 46`, facing +Y front).
 * Replaces medieval forge: dual-column obsidian AI compute tower with glowing liquid-cooling
 * tubes + standing debug terminal console (`$ node --test`).
 */
export function buildShellForgeVolume(active: boolean, animFrame: number): VoxelVolume {
  const v = new VoxelVolume(46, 34, 46);
  const chassis = v.mat('#181f2c', { kind: 'metal' });
  const trim = v.mat('#64748b', { kind: 'metal' });
  const alu = v.mat('#cbd5e1', { kind: 'metal' });
  const coolant = v.mat(active ? (animFrame % 2 === 0 ? '#38bdf8' : '#22d3ee') : '#0369a1', {
    kind: active ? 'emissive' : 'ceramic',
    emissive: active,
  });
  const gpuLed = v.mat(active ? (animFrame % 2 === 0 ? '#34d399' : '#fbbf24') : '#475569', {
    kind: active ? 'emissive' : 'metal',
    emissive: active,
  });
  const termBg = v.mat('#0b1120', { kind: 'ceramic' });
  const termTxt = v.mat(active ? '#34d399' : '#38bdf8', { kind: 'emissive', emissive: true });

  // Liquid-Cooled AI Compute Tower (x: 2..24, y: 4..26, z: 0..44)
  v.fillBox(2, 4, 0, 22, 22, 44, chassis);
  v.fillBox(1, 3, 42, 24, 24, 3, trim);
  v.fillBox(1, 3, 0, 24, 24, 3, trim);
  // Glass front recess revealing twin glowing liquid-cooling columns + GPU blades
  v.fillBox(5, 22, 6, 16, 4, 32, 0);
  v.fillBox(6, 23, 7, 3, 2, 30, coolant);
  v.fillBox(17, 23, 7, 3, 2, 30, coolant);
  for (let bz = 9; bz <= 33; bz += 6) {
    v.fillBox(10, 21, bz, 6, 3, 4, alu);
    v.fillBox(11, 24, bz + 1, 4, 1, 2, gpuLed);
  }
  // Top heat-exchanger radiator fins
  v.fillBox(5, 8, 45, 16, 14, 1, alu);

  // Adjacent Standing Debug Terminal Console (x: 28..44, y: 12..28, z: 0..34)
  v.fillBox(32, 14, 0, 8, 8, 2, trim);
  v.fillBox(34, 16, 2, 4, 4, 18, chassis);
  v.fillBox(27, 14, 19, 18, 12, 3, alu); // standing shelf
  v.fillBox(29, 20, 22, 14, 5, 1, chassis); // compact mechanical keyboard
  v.fillBox(28, 14, 22, 16, 3, 12, chassis); // terminal monitor bezel
  v.fillBox(29, 17, 23, 14, 1, 10, termBg);
  // Glowing live CLI lines (`$ node --test`)
  v.fillBox(30, 17, 30, 9, 1, 1, termTxt);
  v.fillBox(30, 17, 28, 11, 1, 1, active ? gpuLed : termTxt);
  v.fillBox(30, 17, 26, 7 + (animFrame % 2) * 3, 1, 1, termTxt);
  return v;
}

/**
 * 8. Silicon Valley La Marzocco Pour-Over Espresso Bar (`28 × 24 × 34`, facing +Y front).
 */
export function buildCoffeeBarVolume(brewing: boolean, animFrame: number): VoxelVolume {
  const v = new VoxelVolume(28, 24, 34);
  const oak = v.mat('#cfa274', { kind: 'wood' });
  const white = v.mat('#f8fafc', { kind: 'ceramic' });
  const matteBlack = v.mat('#1e2430', { kind: 'metal' });
  const chrome = v.mat('#e2e8f0', { kind: 'metal' });
  const accent = v.mat('#ea580c', { kind: 'ceramic' });
  const steam = v.mat('#f8fafc', { kind: 'emissive', emissive: true });
  const gauge = v.mat('#fef08a', { kind: 'emissive', emissive: true });

  // Modern white-front & natural oak coffee bar counter
  v.fillBox(2, 3, 0, 24, 18, 16, white);
  v.fillBox(0, 1, 16, 28, 22, 3, oak);

  // Sleek Brushed Stainless + Matte-Black Dual-Group La Marzocco Espresso Machine
  v.fillBox(4, 4, 19, 20, 12, 11, matteBlack);
  v.fillBox(5, 5, 30, 18, 10, 2, chrome);
  v.fillBox(6, 15, 19, 16, 5, 3, chrome);
  v.fillBox(7, 15, 26, 14, 3, 3, chrome);
  v.fillBox(4, 4, 29, 20, 2, 1, accent);
  v.fillBox(8, 16, 27, 2, 1, 2, gauge);
  v.fillBox(18, 16, 27, 2, 1, 2, gauge);

  // Stacked white ceramic cups + freshly pulled latte cup
  v.fillBox(8, 8, 32, 3, 3, 2, white);
  v.fillBox(14, 8, 32, 3, 3, 2, white);
  v.fillBox(12, 16, 22, 4, 4, 3, white);
  if (brewing) {
    const sy = animFrame % 2;
    v.set(13, 18, 26 + sy, steam);
    v.set(15, 18, 28 + sy, steam);
    v.set(14, 18, 31, steam);
  }
  return v;
}

/**
 * 9. Blinking Studio GPU/Job Server Rack (`28 × 24 × 48`) — 4 real DSH background job blades!
 */
export function buildServerRackVolume(jobs: readonly LiveBackgroundJob[], animFrame: number): VoxelVolume {
  const v = new VoxelVolume(28, 24, 48);
  const chassis = v.mat('#1e293b', { kind: 'metal' });
  const trim = v.mat('#475569', { kind: 'metal' });
  const blade = v.mat('#0f172a', { kind: 'metal' });
  const ledIdle = v.mat('#475569', { kind: 'matte' });
  const ledRunA = v.mat('#38bdf8', { kind: 'emissive', emissive: true });
  const ledRunB = v.mat('#34d399', { kind: 'emissive', emissive: true });
  const ledDone = v.mat('#10b981', { kind: 'emissive', emissive: true });
  const ledErr = v.mat('#fb7185', { kind: 'emissive', emissive: true });

  v.fillBox(3, 3, 0, 22, 18, 46, chassis);
  v.fillBox(1, 1, 45, 26, 22, 3, trim);
  v.fillBox(1, 1, 0, 26, 22, 3, trim);

  for (let i = 0; i < 4; i += 1) {
    const bz = 6 + i * 10;
    v.fillBox(4, 20, bz, 20, 2, 7, blade);
    const job = jobs[i];
    const ledMat = !job
      ? ledIdle
      : job.status === 'running'
        ? (animFrame + i) % 2 === 0
          ? ledRunA
          : ledRunB
        : job.status === 'completed'
          ? ledDone
          : ledErr;
    v.fillBox(6, 22, bz + 2, 3, 1, 3, ledMat);
    v.fillBox(11, 22, bz + 3, 11, 1, 1, job?.status === 'running' ? ledMat : trim);
  }
  return v;
}

/**
 * 10. Curled-Up Office Ginger Cat on Modern Nordic Felt Pet Bed (`26 × 22 × 18`).
 */
export function buildGuildCatVolume(happy: boolean, animFrame: number): VoxelVolume {
  const v = new VoxelVolume(26, 22, 18);
  const feltOuter = v.mat('#475569', { kind: 'matte' });
  const feltInner = v.mat('#e2e8f0', { kind: 'matte' });
  const ginger = v.mat('#f97316', { kind: 'matte' });
  const stripe = v.mat('#c2410c', { kind: 'matte' });
  const cream = v.mat('#fef3c7', { kind: 'matte' });
  const pink = v.mat('#fda4af', { kind: 'ceramic' });
  const eye = v.mat('#1c1917', { kind: 'ceramic' });

  v.fillEllipsoid(13, 11, 2.4, 10.8, 9.2, 3.2, feltOuter);
  v.fillEllipsoid(13, 11, 3.6, 8.8, 7.2, 1.8, feltInner);

  const breath = happy ? animFrame % 2 : 0;
  v.fillEllipsoid(13, 11, 7.2 + breath * 0.6, 7.4, 6.0, 4.6, ginger);
  v.fillBox(10, 7, 10, 6, 2, 2, stripe);
  v.fillBox(10, 11, 11, 6, 2, 1, stripe);
  v.fillBox(10, 15, 6, 6, 3, 3, cream);

  const hz = happy ? 10 + breath : 8.5;
  v.fillEllipsoid(17, 14, hz, 4.6, 4.0, 4.0, ginger);
  v.fillBox(14, 13, hz + 3, 3, 2, 4, ginger);
  v.fillBox(19, 13, hz + 3, 3, 2, 4, ginger);
  v.fillBox(15, 14, hz + 4, 2, 1, 2, pink);
  v.fillBox(19, 14, hz + 4, 2, 1, 2, pink);
  v.fillBox(15, 18, hz, 2, 1, 1, eye);
  v.fillBox(19, 18, hz, 2, 1, 1, eye);
  v.set(17, 18, hz - 1, pink);

  const tailShift = animFrame % 2 === 0 ? 0 : 1;
  v.fillBox(4, 8 + tailShift, 6, 4, 3, 3, ginger);
  v.fillBox(3, 10 + tailShift, 8, 3, 3, 4, stripe);
  v.fillBox(3, 11 + tailShift, 12, 2, 2, 2, cream);
  return v;
}

/**
 * 11. Silicon Valley Glass Biometric Security Turnstile (`50 × 20 × 38`).
 */
export function buildSecurityGateVolume(pending: boolean, animFrame: number): VoxelVolume {
  const v = new VoxelVolume(50, 20, 38);
  const alu = v.mat('#cbd5e1', { kind: 'metal' });
  const dark = v.mat('#1e293b', { kind: 'metal' });
  const glassOpen = v.mat('#38bdf8', { kind: 'foliage', translucent: true });
  const glassLock = v.mat('#fb7185', { kind: 'emissive', emissive: true });
  const beacon = v.mat(
    pending ? (animFrame % 2 === 0 ? '#ff3b5c' : '#fbbf24') : '#10b981',
    { kind: 'emissive', emissive: true },
  );

  // Twin brushed-aluminum waist-high lobby turnstile pedestals
  v.fillBox(3, 4, 0, 10, 12, 20, alu);
  v.fillBox(4, 5, 19, 8, 10, 2, dark);
  v.fillBox(6, 7, 21, 4, 6, 1, beacon); // glowing RFID badge scanner pad!

  v.fillBox(37, 4, 0, 10, 12, 20, alu);
  v.fillBox(38, 5, 19, 8, 10, 2, dark);
  v.fillBox(40, 7, 21, 4, 6, 1, beacon);

  // Frosted glass wing barriers (closed red when awaiting approval, retracted open when clear!)
  if (pending) {
    v.fillBox(13, 9, 8, 24, 2, 11, glassLock);
    v.fillBox(23, 8, 12, 4, 4, 3, dark);
  } else {
    v.fillBox(13, 9, 8, 4, 2, 11, glassOpen);
    v.fillBox(33, 9, 8, 4, 2, 11, glassOpen);
  }
  return v;
}

/**
 * 12. Sleek Apple-Aluminum Context Memory Compressor Pod (`40 × 30 × 40`).
 */
export function buildCompactorVolume(pressure: number, active: boolean, animFrame: number): VoxelVolume {
  const v = new VoxelVolume(40, 30, 40);
  const alu = v.mat('#cbd5e1', { kind: 'metal' });
  const dark = v.mat('#1e293b', { kind: 'metal' });
  const memCol = v.mat(pressure > 0.75 ? '#fb7185' : '#38bdf8', {
    kind: 'emissive',
    emissive: true,
  });
  const laserRing = v.mat('#a78bfa', { kind: 'emissive', emissive: true });

  // Brushed aluminum base + twin side rails + glass-framed memory cylinder
  v.fillBox(4, 4, 0, 32, 22, 5, dark);
  v.fillBox(3, 3, 5, 34, 24, 2, alu);
  v.fillBox(5, 11, 7, 4, 8, 27, alu);
  v.fillBox(31, 11, 7, 4, 8, 27, alu);
  v.fillBox(3, 3, 34, 34, 24, 3, alu);
  v.fillBox(14, 11, 37, 12, 8, 2, laserRing);

  // Glowing Context Memory Pressure Cylinder
  const fillH = Math.max(3, Math.min(20, Math.round(pressure * 20)));
  v.fillCylinder(20, 15, 7, fillH, 8, 7, memCol);

  // Animated Violet Compression Ring
  const ringZ = active ? (animFrame % 2 === 0 ? 12 : 19) : 27;
  v.fillCylinder(20, 15, ringZ, 3, 10, 9, laserRing, 2.2);
  return v;
}

/**
 * 13. Holographic API Cloud Hub (`38 × 22 × 44`) — replaces medieval stone MCP portal!
 */
export function buildMcpPortalVolume(active: boolean, animFrame: number): VoxelVolume {
  const v = new VoxelVolume(38, 22, 44);
  const alu = v.mat('#cbd5e1', { kind: 'metal' });
  const dark = v.mat('#181f2c', { kind: 'metal' });
  const glowA = v.mat(active ? '#38bdf8' : '#6366f1', { kind: active ? 'emissive' : 'ceramic', emissive: active });
  const glowB = v.mat(active ? '#a78bfa' : '#4338ca', { kind: active ? 'emissive' : 'foliage', emissive: active, translucent: true });

  // Sleek aluminum & obsidian arch frame
  v.fillBox(4, 4, 0, 30, 14, 4, dark);
  v.fillBox(6, 7, 4, 4, 8, 34, alu);
  v.fillBox(28, 7, 4, 4, 8, 34, alu);
  v.fillBox(5, 6, 37, 28, 10, 4, alu);
  v.fillBox(12, 16, 38, 14, 1, 2, glowA);

  // Floating fiber-optic holographic rings inside the cloud hub
  for (let z = 9; z <= 33; z += 6) {
    const phase = (Math.floor(z / 6) + animFrame) % 2 === 0;
    v.fillBox(12, 10, z, 14, 2, 2, phase ? glowA : glowB);
  }
  v.fillBox(18, 10, 7, 2, 2, 29, glowA);
  return v;
}

/**
 * 14. Starlink-Style Satellite Fiber Uplink Station (`32 × 26 × 42`) — replaces medieval pigeon tower!
 */
export function buildWebPerchVolume(active: boolean): VoxelVolume {
  const v = new VoxelVolume(32, 26, 42);
  const steel = v.mat('#334155', { kind: 'metal' });
  const alu = v.mat('#cbd5e1', { kind: 'metal' });
  const dish = v.mat('#f8fafc', { kind: 'ceramic' });
  const beacon = v.mat(active ? '#38bdf8' : '#10b981', { kind: 'emissive', emissive: true });

  // Pedestal base & mast
  v.fillBox(8, 7, 0, 16, 12, 4, steel);
  v.fillBox(13, 11, 4, 6, 4, 18, alu);
  // Tilted rectangular/elliptical white ceramic satellite dish
  for (let i = 0; i < 12; i += 1) {
    v.fillBox(6, 8 + Math.floor(i * 0.7), 22 + i, 20, 3, 2, dish);
  }
  // Glowing signal feed beacon
  v.fillBox(14, 14, 34, 4, 4, 3, beacon);
  v.fillBox(10, 18, 8, 12, 2, 7, steel);
  v.fillBox(11, 20, 9, 10, 1, 5, beacon);
  return v;
}

/**
 * 15. Glass Product Launch Display Pod (`34 × 24 × 30`) — replaces medieval treasure chest!
 */
export function buildDeliveryChestVolume(open: boolean): VoxelVolume {
  const v = new VoxelVolume(34, 24, 30);
  const alu = v.mat('#e2e8f0', { kind: 'metal' });
  const dark = v.mat('#1e293b', { kind: 'metal' });
  const trophy = v.mat('#fbbf24', { kind: open ? 'emissive' : 'metal', emissive: open });
  const ring = v.mat('#38bdf8', { kind: 'emissive', emissive: true });

  // Illuminated Apple-Store style display pedestal
  v.fillBox(5, 4, 0, 24, 16, 12, dark);
  v.fillBox(4, 3, 12, 26, 18, 2, alu);
  v.fillBox(8, 7, 14, 18, 10, 1, ring);
  // Corner glass showcase posts + top rim
  for (const [px, py] of [
    [6, 5],
    [26, 5],
    [6, 17],
    [26, 17],
  ]) {
    v.fillBox(px, py, 14, 2, 2, 13, alu);
  }
  v.fillBox(6, 5, 27, 22, 14, 1, alu);
  // Floating Golden Product Ship Trophy Cube
  v.fillBox(13, 9, open ? 18 : 16, 8, 6, 7, trophy);
  return v;
}

/**
 * 16. NEW! Silicon Valley Motorized Smart Treadmill (`36 × 24 × 34`, facing +Y front).
 */
export function buildTreadmillVolume(running: boolean, animFrame: number): VoxelVolume {
  const v = new VoxelVolume(36, 24, 34);
  const frame = v.mat('#1e2430', { kind: 'metal' });
  const silver = v.mat('#94a3b8', { kind: 'metal' });
  const belt = v.mat('#111827', { kind: 'matte' });
  const stripe = v.mat(running ? '#38bdf8' : '#334155', {
    kind: running ? 'emissive' : 'matte',
    emissive: running,
  });
  const screen = v.mat(running ? (animFrame % 2 === 0 ? '#34d399' : '#38bdf8') : '#1e3a5f', {
    kind: running ? 'emissive' : 'ceramic',
    emissive: running,
  });
  const pulse = v.mat('#fb7185', { kind: 'emissive', emissive: running });

  // Sleek inclined running deck & textured belt (x: 4..32, y: 2..22, z: 0..6)
  v.fillBox(4, 2, 0, 28, 20, 4, frame);
  v.fillBox(4, 2, 4, 28, 3, 2, silver);
  v.fillBox(4, 19, 4, 28, 3, 2, silver);
  v.fillBox(7, 5, 4, 22, 14, 1, belt);

  // Animated belt pace stripes when treadmill is running!
  const off = running ? (animFrame % 3) * 3 : 0;
  for (let bx = 8 + off; bx < 28; bx += 7) {
    v.fillBox(bx, 7, 5, 2, 10, 1, stripe);
  }

  // Front motor hood & twin angled uprights (x: 24..32)
  v.fillBox(25, 3, 4, 8, 18, 6, frame);
  v.fillBox(26, 3, 10, 3, 3, 19, frame);
  v.fillBox(26, 18, 10, 3, 3, 19, frame);
  // Side ergonomic safety handrails with silver heart-rate grips
  v.fillBox(15, 3, 20, 12, 2, 2, silver);
  v.fillBox(15, 19, 20, 12, 2, 2, silver);

  // Smart Touchscreen Console facing runner (-X)
  v.fillBox(23, 4, 24, 6, 16, 9, frame);
  v.fillBox(22, 6, 25, 2, 12, 7, screen);
  v.fillBox(22, 8, 28, 1, 4, 2, pulse); // heart-rate BPM readout
  return v;
}

/**
 * 17. NEW! Silicon Valley Olympic Power Cage & Bench Press (`38 × 28 × 42`, facing +Y front).
 * Matte-black 4-post steel cage, padded leather bench, chrome Olympic barbell & red/blue bumper plates!
 */
export function buildBarbellRackVolume(pumping: boolean, animFrame: number): VoxelVolume {
  const v = new VoxelVolume(38, 28, 42);
  const steel = v.mat('#181f2c', { kind: 'metal' });
  const steelMid = v.mat('#475569', { kind: 'metal' });
  const leather = v.mat('#334155', { kind: 'matte' });
  const chrome = v.mat('#e2e8f0', { kind: 'metal' });
  const plateRed = v.mat('#ef4444', { kind: 'ceramic' });
  const plateBlue = v.mat('#2563eb', { kind: 'ceramic' });

  // Matte-black 4-post steel power cage base & uprights
  v.fillBox(6, 3, 0, 26, 3, 2, steel);
  v.fillBox(6, 22, 0, 26, 3, 2, steel);
  v.fillBox(6, 3, 0, 3, 22, 2, steel);
  v.fillBox(29, 3, 0, 3, 22, 2, steel);

  for (const [ux, uy] of [
    [6, 4],
    [29, 4],
    [6, 21],
    [29, 21],
  ]) {
    v.fillBox(ux, uy, 2, 3, 3, 38, steel);
  }
  // Top crossbars & pull-up bar
  v.fillBox(6, 4, 38, 26, 3, 2, steel);
  v.fillBox(6, 21, 38, 26, 3, 2, steel);
  v.fillBox(6, 4, 38, 3, 20, 2, steel);
  v.fillBox(29, 4, 38, 3, 20, 2, steel);
  v.fillBox(9, 13, 39, 20, 2, 2, chrome); // top chrome pull-up bar!

  // Padded Leather Bench centered inside cage
  v.fillBox(15, 7, 2, 8, 3, 9, steelMid);
  v.fillBox(15, 19, 2, 8, 3, 9, steelMid);
  v.fillBox(14, 6, 11, 10, 17, 3, leather);

  // Chrome Olympic Barbell + Round Vertical Red (25kg) & Blue (20kg) Bumper Plates!
  const barZ = pumping ? (animFrame % 2 === 0 ? 28 : 21) : 22;
  v.fillBox(1, 13, barZ, 36, 2, 2, chrome);
  const drawPlate = (xStart: number, thick: number, radius: number, matId: number) => {
    const cy = 14;
    const cz = barZ + 1;
    for (let z = Math.max(0, Math.floor(cz - radius)); z <= Math.min(41, Math.ceil(cz + radius)); z += 1) {
      for (let y = Math.max(0, Math.floor(cy - radius)); y <= Math.min(27, Math.ceil(cy + radius)); y += 1) {
        const dy = y - cy;
        const dz = z - cz;
        if (dy * dy + dz * dz <= radius * radius) {
          v.fillBox(xStart, y, z, thick, 1, 1, matId);
        }
      }
    }
  };
  drawPlate(4, 2, 5.2, plateRed);
  drawPlate(2, 2, 4.3, plateBlue);
  drawPlate(32, 2, 5.2, plateRed);
  drawPlate(34, 2, 4.3, plateBlue);
  return v;
}

/**
 * 18. NEW! 3-Tier Chrome & Rubber Dumbbell Rack + Kettlebell (`28 × 16 × 22`).
 */
export function buildDumbbellRackVolume(): VoxelVolume {
  const v = new VoxelVolume(28, 16, 22);
  const frame = v.mat('#1e2430', { kind: 'metal' });
  const rubber = v.mat('#0f172a', { kind: 'matte' });
  const chrome = v.mat('#e2e8f0', { kind: 'metal' });
  const teal = v.mat('#14b8a6', { kind: 'ceramic' });

  // A-frame rack uprights & two slanted dumbbell trays
  v.fillBox(2, 3, 0, 3, 10, 17, frame);
  v.fillBox(19, 3, 0, 3, 10, 17, frame);
  v.fillBox(4, 4, 6, 16, 8, 2, frame);
  v.fillBox(4, 5, 13, 16, 7, 2, frame);

  // Graduated hex dumbbells on lower & upper tiers
  for (const bx of [6, 11, 16]) {
    v.fillBox(bx, 5, 8, 3, 2, 3, rubber);
    v.fillBox(bx, 9, 8, 3, 2, 3, rubber);
    v.fillBox(bx + 1, 7, 9, 1, 2, 1, chrome);

    v.fillBox(bx, 6, 15, 2, 2, 3, rubber);
    v.fillBox(bx, 10, 15, 2, 2, 3, rubber);
    v.fillBox(bx, 8, 16, 2, 2, 1, chrome);
  }

  // Bright Teal Kettlebell sitting beside the rack
  v.fillEllipsoid(24.5, 8, 4, 2.8, 2.8, 3.2, teal);
  v.fillBox(23, 7, 7, 3, 2, 3, teal);
  v.fillBox(24, 7, 7, 1, 2, 2, 0);
  return v;
}

/**
 * 19. NEW! Pro Tempered-Glass Basketball Hoop Stanchion (`38 × 28 × 58`, facing +Y front!).
 * Place at East baseline with `objYaw = Math.PI / 2` so the backboard, orange rim & white net
 * overhang directly WEST onto the painted blue half-court lane!
 */
export function buildBasketballHoopVolume(swishFlash: boolean): VoxelVolume {
  const v = new VoxelVolume(38, 28, 58);
  const padDark = v.mat('#1e293b', { kind: 'matte' });
  const padBlue = v.mat('#1d4ed8', { kind: 'ceramic' });
  const steel = v.mat('#334155', { kind: 'metal' });
  const glass = v.mat('#dbeafe', { kind: 'foliage', translucent: true });
  const borderWhite = v.mat('#ffffff', { kind: 'ceramic' });
  const shooterRed = v.mat('#ef4444', { kind: 'ceramic' });
  const rimOrange = v.mat(swishFlash ? '#fbbf24' : '#f97316', {
    kind: swishFlash ? 'emissive' : 'metal',
    emissive: swishFlash,
  });
  const netWhite = v.mat('#f8fafc', { kind: 'ceramic' });

  // Heavy Padded Stanchion Base (back: y = 1..11)
  v.fillBox(11, 1, 0, 16, 11, 9, padDark);
  v.fillBox(12, 2, 9, 14, 9, 2, padBlue);
  // Heavy Steel Mast + Padded Front Cushion + Gooseneck Extension Arm
  v.fillBox(16, 5, 11, 6, 5, 36, steel);
  v.fillBox(15, 9, 11, 8, 2, 22, padBlue); // blue safety pole pad!
  v.fillBox(17, 10, 42, 4, 8, 4, steel); // horizontal extension arm to backboard

  // Pro Tempered-Glass Backboard (x: 5..33, y: 17..18, z: 36..56)
  v.fillBox(5, 17, 36, 28, 2, 20, glass);
  // Crisp White Outer Backboard Frame
  v.fillBox(5, 17, 36, 28, 2, 2, borderWhite);
  v.fillBox(5, 17, 54, 28, 2, 2, borderWhite);
  v.fillBox(5, 17, 36, 2, 2, 20, borderWhite);
  v.fillBox(31, 17, 36, 2, 2, 20, borderWhite);
  // Iconic Red Shooter's Square above the rim!
  v.fillBox(14, 18, 41, 10, 1, 1, shooterRed);
  v.fillBox(14, 18, 48, 10, 1, 1, shooterRed);
  v.fillBox(14, 18, 41, 1, 1, 8, shooterRed);
  v.fillBox(23, 18, 41, 1, 1, 8, shooterRed);

  // Glossy Orange Breakaway Rim (y: 19..26, z: 38..39)
  v.fillBox(15, 19, 38, 8, 8, 2, rimOrange);
  v.fillBox(16, 20, 38, 6, 6, 2, 0); // hollow hoop center!

  // Sculpted Tapered White Woven Mesh Net (z: 31..38)
  const flare = swishFlash ? 1 : 0;
  for (let nz = 32; nz <= 37; nz += 1) {
    const shrink = nz < 35 ? 1 : 0;
    const x0 = 15 + shrink - (nz < 34 ? flare : 0);
    const x1 = 22 - shrink + (nz < 34 ? flare : 0);
    const y0 = 19 + shrink;
    const y1 = 26 - shrink;
    for (let nx = x0; nx <= x1; nx += 1) {
      for (let ny = y0; ny <= y1; ny += 1) {
        const isEdge = nx === x0 || nx === x1 || ny === y0 || ny === y1;
        if (isEdge && (nx + ny + nz) % 2 === 0) {
          v.set(nx, ny, nz, netWhite);
        }
      }
    }
  }
  return v;
}

/**
 * 20. NEW! 3D Orange Textured Leather Basketball (`10 × 10 × 10`).
 */
export function buildBasketballVolume(): VoxelVolume {
  const v = new VoxelVolume(10, 10, 10);
  const orange = v.mat('#ea580c', { kind: 'ceramic' });
  const rib = v.mat('#1c1917', { kind: 'matte' });
  v.fillEllipsoid(5, 5, 5, 4.3, 4.3, 4.3, orange);
  // Classic basketball black meridian & equator ribs
  for (let i = 1; i < 9; i += 1) {
    if (v.get(i, 5, 9 - Math.abs(i - 5)) !== 0) v.set(i, 5, 9 - Math.abs(i - 5), rib);
    if (v.get(5, i, 5) !== 0) {
      v.set(5, i, 9, rib);
      v.set(5, i, 1, rib);
    }
  }
  for (let x = 1; x < 9; x += 1) {
    for (let y = 1; y < 9; y += 1) {
      if ((x === 5 || y === 5) && v.get(x, y, 5) !== 0) {
        v.set(x, y, 5, rib);
      }
    }
  }
  return v;
}

/**
 * 21. Tiny 3D Props (Paper Ball, Flying Doc/Envelope, Helper Drone).
 */
export function buildPropVolume(kind: VoxelPropKind, accentHex = '#38bdf8'): VoxelVolume {
  if (kind === 'paperBall') {
    const v = new VoxelVolume(8, 8, 8);
    v.fillEllipsoid(4, 4, 4, 3.0, 3.0, 2.8, v.mat('#f1f5f9', { kind: 'matte' }));
    return v;
  }
  if (kind === 'drone') {
    const v = new VoxelVolume(12, 12, 10);
    const body = v.mat('#1e293b', { kind: 'metal' });
    const core = v.mat(accentHex, { kind: 'emissive', emissive: true });
    const rotor = v.mat('#cbd5e1', { kind: 'metal' });
    v.fillBox(3, 3, 2, 6, 6, 4, body);
    v.fillBox(4, 4, 3, 4, 4, 2, core);
    v.fillBox(0, 5, 7, 12, 2, 1, rotor);
    v.fillBox(5, 0, 7, 2, 12, 1, rotor);
    return v;
  }
  const v = new VoxelVolume(11, 11, 11);
  const main = v.mat(kind === 'warrant' ? '#fb7185' : kind === 'coffeeCup' ? '#f8fafc' : '#38bdf8', {
    kind: kind === 'scroll' ? 'emissive' : 'ceramic',
    emissive: kind === 'scroll',
  });
  const trim = v.mat('#475569', { kind: 'metal' });
  v.fillBox(3, 3, 2, 5, 5, 7, main);
  v.fillBox(2, 4, 2, 7, 3, 2, trim);
  return v;
}

/**
 * Bounded Stamp Cache for Projected 3D VoxelSpriteStamps.
 */
export class VoxelStampCache {
  private readonly volumeCache = new Map<string, VoxelVolume>();
  private readonly stampCache = new Map<string, VoxelSpriteStamp>();
  private readonly maxStamps = 960;

  clearCustomKeyPrefix(prefix: string): void {
    for (const k of this.volumeCache.keys()) {
      if (k.startsWith(prefix)) this.volumeCache.delete(k);
    }
    for (const k of this.stampCache.keys()) {
      if (k.startsWith(prefix)) this.stampCache.delete(k);
    }
  }

  getOrBuildVolume(key: string, builder: () => VoxelVolume): VoxelVolume {
    let vol = this.volumeCache.get(key);
    if (!vol) {
      vol = builder();
      if (this.volumeCache.size > 180) {
        const oldest = this.volumeCache.keys().next().value;
        if (oldest !== undefined) this.volumeCache.delete(oldest);
      }
      this.volumeCache.set(key, vol);
    }
    return vol;
  }

  getStamp(
    volKey: string,
    buildVolume: () => VoxelVolume,
    camYaw: number,
    objYaw: number,
    pitch: number,
    theme: 'dark' | 'light',
    renderScale = 1,
  ): VoxelSpriteStamp {
    const rs = renderScale >= 2 ? 2 : 1;
    const relYaw = camYaw + objYaw;
    const relStep = quantizeYawStep(relYaw);
    const lightStep = Math.round(((((objYaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2)) * 12) % 12;
    const pitchStep = quantizePitchStep(pitch);
    const cacheKey = `${volKey}:${theme}:${rs}:${relStep}:${lightStep}:${pitchStep}`;

    let stamp = this.stampCache.get(cacheKey);
    if (!stamp) {
      const vol = this.getOrBuildVolume(volKey, buildVolume);
      stamp = projectVoxelVolume(
        vol,
        stepToRad(relStep),
        pitchStep / 24,
        theme,
        -0.46,
        -0.54,
        0.72,
        (lightStep / 12) * Math.PI * 2,
        rs,
      );
      if (this.stampCache.size >= this.maxStamps) {
        let drop = 240;
        for (const k of this.stampCache.keys()) {
          this.stampCache.delete(k);
          drop -= 1;
          if (drop <= 0) break;
        }
      }
      this.stampCache.set(cacheKey, stamp);
    }
    return stamp;
  }
}
