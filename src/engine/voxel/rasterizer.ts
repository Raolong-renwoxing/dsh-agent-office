/**
 * Hi-Bit Pure-CPU 3D Voxel Volume & Inverse-Projected Depth-Buffer Rasterizer.
 *
 * Combines techniques from:
 *   - fofr.ai/monstera-pixel-to-3d: 1× unscaled integer inverse-projection, half-pixel
 *     symmetry (+0.5), fractional height stepping, and unified depth-buffer outlining.
 *   - MagicaVoxel & DivineVoxelEngine: Offline-baked 26-neighbor Voxel Ambient Occlusion
 *     (computed once per volume -> 0 runtime overhead!).
 *   - obelisk.js: Crisp 1px specular bevel rim highlights on lit convex top ridges.
 *   - tommyettinger/isonomicon: Sel-Out hue-adaptive crease shading + 1px crisp silhouette.
 */
import {
  BAYER_4X4,
  buildOklabMaterialRamp,
  darkenAbgr,
  selOutCreaseAbgr,
  type OklabMaterialRamp,
  type VoxelMaterialKind,
} from './oklab.ts';

export interface VoxelMaterialDef {
  readonly color: string;
  readonly kind?: VoxelMaterialKind;
  readonly emissive?: boolean;
  readonly translucent?: boolean;
}

export class VoxelVolume {
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
  readonly data: Uint8Array;
  readonly palette: VoxelMaterialDef[];
  private readonly matIndexByKey = new Map<string, number>();
  private bakedAo: Uint8Array | null = null;

  constructor(sx: number, sy: number, sz: number) {
    this.sx = sx;
    this.sy = sy;
    this.sz = sz;
    this.data = new Uint8Array(sx * sy * sz);
    this.palette = [{ color: '#000000' }];
  }

  mat(
    color: string,
    options?: { emissive?: boolean; translucent?: boolean; kind?: VoxelMaterialKind },
  ): number {
    const kind = options?.kind ?? (options?.emissive ? 'emissive' : options?.translucent ? 'foliage' : 'matte');
    const key = `${color}:${kind}:${options?.emissive ? 1 : 0}:${options?.translucent ? 1 : 0}`;
    const existing = this.matIndexByKey.get(key);
    if (existing !== undefined) return existing;
    const idx = this.palette.length;
    if (idx >= 255) return 254;
    this.palette.push({
      color,
      kind,
      emissive: options?.emissive || kind === 'emissive',
      translucent: options?.translucent || kind === 'foliage',
    });
    this.matIndexByKey.set(key, idx);
    return idx;
  }

  set(x: number, y: number, z: number, matId: number): void {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    if (ix < 0 || ix >= this.sx || iy < 0 || iy >= this.sy || iz < 0 || iz >= this.sz) return;
    this.data[(iz * this.sy + iy) * this.sx + ix] = matId;
    this.bakedAo = null;
  }

  get(ix: number, iy: number, iz: number): number {
    if (ix < 0 || ix >= this.sx || iy < 0 || iy >= this.sy || iz < 0 || iz >= this.sz) return 0;
    return this.data[(iz * this.sy + iy) * this.sx + ix];
  }

  fillBox(x0: number, y0: number, z0: number, w: number, d: number, h: number, matId: number): void {
    const xa = Math.max(0, Math.floor(x0));
    const xb = Math.min(this.sx, Math.floor(x0 + w));
    const ya = Math.max(0, Math.floor(y0));
    const yb = Math.min(this.sy, Math.floor(y0 + d));
    const za = Math.max(0, Math.floor(z0));
    const zb = Math.min(this.sz, Math.floor(z0 + h));
    for (let z = za; z < zb; z += 1) {
      const zOff = z * this.sy;
      for (let y = ya; y < yb; y += 1) {
        const rowOff = (zOff + y) * this.sx;
        for (let x = xa; x < xb; x += 1) {
          this.data[rowOff + x] = matId;
        }
      }
    }
    this.bakedAo = null;
  }

  fillEllipsoid(
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    matId: number,
  ): void {
    const xa = Math.max(0, Math.floor(cx - rx));
    const xb = Math.min(this.sx - 1, Math.ceil(cx + rx));
    const ya = Math.max(0, Math.floor(cy - ry));
    const yb = Math.min(this.sy - 1, Math.ceil(cy + ry));
    const za = Math.max(0, Math.floor(cz - rz));
    const zb = Math.min(this.sz - 1, Math.ceil(cz + rz));
    for (let z = za; z <= zb; z += 1) {
      const dz = (z + 0.5 - cz) / Math.max(0.5, rz);
      for (let y = ya; y <= yb; y += 1) {
        const dy = (y + 0.5 - cy) / Math.max(0.5, ry);
        for (let x = xa; x <= xb; x += 1) {
          const dx = (x + 0.5 - cx) / Math.max(0.5, rx);
          if (dx * dx + dy * dy + dz * dz <= 1.0) {
            this.data[(z * this.sy + y) * this.sx + x] = matId;
          }
        }
      }
    }
    this.bakedAo = null;
  }

  fillCylinder(
    cx: number,
    cy: number,
    z0: number,
    h: number,
    rx: number,
    ry: number,
    matId: number,
    hollowWall = 0,
  ): void {
    const xa = Math.max(0, Math.floor(cx - rx));
    const xb = Math.min(this.sx - 1, Math.ceil(cx + rx));
    const ya = Math.max(0, Math.floor(cy - ry));
    const yb = Math.min(this.sy - 1, Math.ceil(cy + ry));
    const za = Math.max(0, Math.floor(z0));
    const zb = Math.min(this.sz, Math.floor(z0 + h));
    const innerRx = Math.max(0, rx - hollowWall);
    const innerRy = Math.max(0, ry - hollowWall);
    for (let z = za; z < zb; z += 1) {
      for (let y = ya; y <= yb; y += 1) {
        const dy = (y + 0.5 - cy) / Math.max(0.5, ry);
        const idy = hollowWall > 0 ? (y + 0.5 - cy) / Math.max(0.5, innerRy) : 2;
        for (let x = xa; x <= xb; x += 1) {
          const dx = (x + 0.5 - cx) / Math.max(0.5, rx);
          const r2 = dx * dx + dy * dy;
          if (r2 <= 1.0) {
            if (hollowWall > 0 && innerRx > 0 && innerRy > 0) {
              const idx = (x + 0.5 - cx) / Math.max(0.5, innerRx);
              if (idx * idx + idy * idy < 1.0) continue;
            }
            this.data[(z * this.sy + y) * this.sx + x] = matId;
          }
        }
      }
    }
    this.bakedAo = null;
  }

  carveSphere(cx: number, cy: number, cz: number, rad: number): void {
    this.fillEllipsoid(cx, cy, cz, rad, rad, rad, 0);
  }

  /**
   * Offline-baked 26-neighbor Voxel Ambient Occlusion (MagicaVoxel / DivineVoxelEngine style).
   * Computed once per volume and cached in a compact Uint8Array (`0` = wide open, `255` = deep crevice).
   */
  getBakedAo(): Uint8Array {
    if (this.bakedAo) return this.bakedAo;
    const { sx, sy, sz, data } = this;
    const ao = new Uint8Array(sx * sy * sz);

    for (let z = 0; z < sz; z += 1) {
      const zOff = z * sy;
      for (let y = 0; y < sy; y += 1) {
        const rowOff = (zOff + y) * sx;
        for (let x = 0; x < sx; x += 1) {
          const idx = rowOff + x;
          if (data[idx] === 0) continue;

          // Weight upper & upper-diagonal neighbors heavier so overhangs, hat brims,
          // shelf recesses, and hollow terracotta pots get rich, authentic crevice AO!
          let occ = 0;
          for (let dz = 0; dz <= 1; dz += 1) {
            const nz = z + dz;
            if (nz >= sz) continue;
            const nzOff = nz * sy;
            const wZ = dz === 1 ? 1.45 : 0.75;
            for (let dy = -1; dy <= 1; dy += 1) {
              const ny = y + dy;
              if (ny < 0 || ny >= sy) continue;
              const nyOff = (nzOff + ny) * sx;
              for (let dx = -1; dx <= 1; dx += 1) {
                if (dx === 0 && dy === 0 && dz === 0) continue;
                const nx = x + dx;
                if (nx < 0 || nx >= sx) continue;
                if (data[nyOff + nx] !== 0) {
                  const manhattan = Math.abs(dx) + Math.abs(dy) + dz;
                  occ += wZ * (manhattan === 1 ? 1.0 : manhattan === 2 ? 0.65 : 0.42);
                }
              }
            }
          }
          // Ground bounce occlusion at z === 0
          if (z === 0) occ += 1.4;
          ao[idx] = Math.min(255, Math.round((occ / 12.5) * 255));
        }
      }
    }

    this.bakedAo = ao;
    return ao;
  }
}

export interface PixelBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

export interface VoxelSpriteStamp {
  readonly w: number;
  readonly h: number;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly renderScale: number;
  readonly color: Uint32Array;
  readonly depth: Float32Array;
  /** Bit 0: emissive, Bit 1: translucent */
  readonly flags: Uint8Array;
  /** Pre-computed per-pixel Oklab Sel-Out crease shade! */
  readonly crease: Uint32Array;
  /** Compact height footprint (maxZ per local column) for crisp CPU directional cast shadows! */
  readonly shadowMaskW: number;
  readonly shadowMaskH: number;
  readonly shadowHeight: Uint8Array;
  readonly maxShadowH: number;
}

const NEG_INF = -1e9;

/**
 * Project a 3D VoxelVolume into a 1× (`renderScale = 1`) or True 1080p Miniature Figurine
 * (`renderScale = 2`) VoxelSpriteStamp.
 *
 * At `renderScale = 2`:
 *   - Samples continuous sub-voxel coordinates at 2× screen density with fractional height stepping
 *   - Computes smooth 3×3×3 weighted surface normals for sculpted ceramic/wood/foliage curvature
 *   - Applies Blinn-Phong Oklab specular catchlights on glossy ceramic & metal figurines
 *   - Uses 12-band fine Oklab figurine gradients while keeping razor-sharp 1-1080p-pixel contours!
 */
export function projectVoxelVolume(
  vol: VoxelVolume,
  relYaw: number,
  pitch: number,
  theme: 'dark' | 'light',
  lightWorldX = -0.46,
  lightWorldY = -0.54,
  lightWorldZ = 0.72,
  objYaw = 0,
  renderScale = 1,
): VoxelSpriteStamp {
  const rs = renderScale >= 2 ? 2 : 1;
  const invRs = 1 / rs;
  const cosY = Math.cos(relYaw);
  const sinY = Math.sin(relYaw);
  const sinP = Math.max(0.28, Math.sin(pitch));
  const cosP = Math.max(0.25, Math.cos(pitch));

  const halfX = vol.sx * 0.5;
  const halfY = vol.sy * 0.5;
  const maxR = Math.ceil(Math.hypot(halfX, halfY)) + 2;
  const maxYDown = Math.ceil(maxR * sinP * rs) + 2;
  const maxYUp = Math.ceil((maxR * sinP + vol.sz * cosP) * rs) + 2;

  const w = maxR * 2 * rs + 4;
  const h = maxYUp + maxYDown + 4;
  const anchorX = maxR * rs + 2;
  const anchorY = maxYUp + 2;

  const size = w * h;
  const color = new Uint32Array(size);
  const depth = new Float32Array(size);
  const flags = new Uint8Array(size);
  const crease = new Uint32Array(size);
  depth.fill(NEG_INF);

  const bakedAo = vol.getBakedAo();

  const ramps: OklabMaterialRamp[] = new Array(vol.palette.length);
  for (let i = 1; i < vol.palette.length; i += 1) {
    const m = vol.palette[i];
    ramps[i] = buildOklabMaterialRamp(m.color, theme, {
      kind: m.kind,
      emissive: m.emissive,
      translucent: m.translucent,
    });
  }

  const cosO = Math.cos(-objYaw);
  const sinO = Math.sin(-objYaw);
  const lLen = Math.hypot(lightWorldX, lightWorldY, lightWorldZ) || 1;
  const wx = lightWorldX / lLen;
  const wy = lightWorldY / lLen;
  const wz = lightWorldZ / lLen;
  const lxDir = wx * cosO - wy * sinO;
  const lyDir = wx * sinO + wy * cosO;
  const lzDir = wz;

  // View vector in volume-local space (for Blinn-Phong ceramic/metal figurine sheen at rs=2!)
  const vxCam = Math.sin(relYaw) * cosP;
  const vyCam = Math.cos(relYaw) * cosP;
  const vzCam = sinP;
  let hx = lxDir + vxCam;
  let hy = lyDir + vyCam;
  let hz = lzDir + vzCam;
  const hLen = Math.hypot(hx, hy, hz) || 1;
  hx /= hLen;
  hy /= hLen;
  hz /= hLen;

  // Fractional vertical step seals horizontal gaps even at 2× 1080p density!
  const zStep = rs >= 2 ? 0.34 : cosP > 0.6 ? 0.5 : 1.0;
  const sx = vol.sx;
  const sy = vol.sy;
  const sz = vol.sz;
  const data = vol.data;
  const sliceSpanY = Math.ceil(maxR * sinP * rs) + 1;
  const invSinP = 1 / sinP;
  const minPx = Math.max(0, anchorX - maxR * rs);
  const maxPx = Math.min(w - 1, anchorX + maxR * rs);

  for (let fz = 0; fz < sz; fz += zStep) {
    const iz = Math.floor(fz);
    const zPlaneOffset = iz * sy;
    const sliceCenterY = anchorY - fz * cosP * rs;
    const minPy = Math.max(0, Math.floor(sliceCenterY - sliceSpanY));
    const maxPy = Math.min(h - 1, Math.ceil(sliceCenterY + sliceSpanY));

    for (let py = minPy; py <= maxPy; py += 1) {
      const ry = (py + 0.5 - sliceCenterY) * invRs * invSinP;
      if (ry < -maxR || ry > maxR) continue;
      const d = (ry * cosP + fz * sinP) * rs;
      const rowBase = py * w;
      const rySinY = ry * sinY + halfX;
      const ryCosY = ry * cosY + halfY;

      for (let px = minPx; px <= maxPx; px += 1) {
        const idx = rowBase + px;
        if (d <= depth[idx]) continue;

        const rx = (px + 0.5 - anchorX) * invRs;
        const fx = rx * cosY + rySinY;
        const vx = Math.floor(fx);
        if (vx < 0 || vx >= sx) continue;
        const fy = -rx * sinY + ryCosY;
        const vy = Math.floor(fy);
        if (vy < 0 || vy >= sy) continue;

        const vIdx = (zPlaneOffset + vy) * sx + vx;
        const matId = data[vIdx];
        if (matId === 0) continue;

        depth[idx] = d;
        const ramp = ramps[matId];
        crease[idx] = ramp.creaseShade;
        if (ramp.emissive) {
          color[idx] = rs >= 2 ? ramp.figurineLevels[9] : ramp.levels[4];
          flags[idx] = 1;
          continue;
        }

        const xp = vx + 1 < sx && data[(zPlaneOffset + vy) * sx + (vx + 1)] !== 0 ? 1 : 0;
        const xm = vx > 0 && data[(zPlaneOffset + vy) * sx + (vx - 1)] !== 0 ? 1 : 0;
        const yp = vy + 1 < sy && data[(zPlaneOffset + (vy + 1)) * sx + vx] !== 0 ? 1 : 0;
        const ym = vy > 0 && data[(zPlaneOffset + (vy - 1)) * sx + vx] !== 0 ? 1 : 0;
        const zp = iz + 1 < sz && data[((iz + 1) * sy + vy) * sx + vx] !== 0 ? 1 : 0;
        const zm = iz > 0 && data[((iz - 1) * sy + vy) * sx + vx] !== 0 ? 1 : 0;

        let nx = xm - xp;
        let ny = ym - yp;
        let nz = zm - zp;

        // At 1080p figurine scale (`rs === 2`), blend 26-neighbor gradient for silky sculpted curvature!
        if (rs >= 2) {
          let gx = nx * 2.0;
          let gy = ny * 2.0;
          let gz = nz * 2.0;
          for (let dz = -1; dz <= 1; dz += 1) {
            const nzCoord = iz + dz;
            if (nzCoord < 0 || nzCoord >= sz) continue;
            const zOff = nzCoord * sy;
            for (let dy = -1; dy <= 1; dy += 1) {
              const nyCoord = vy + dy;
              if (nyCoord < 0 || nyCoord >= sy) continue;
              const yOff = (zOff + nyCoord) * sx;
              for (let dx = -1; dx <= 1; dx += 1) {
                if ((dx === 0 && dy === 0) || (dx === 0 && dz === 0) || (dy === 0 && dz === 0)) continue;
                const nxCoord = vx + dx;
                if (nxCoord < 0 || nxCoord >= sx) continue;
                if (data[yOff + nxCoord] !== 0) {
                  gx -= dx * 0.55;
                  gy -= dy * 0.55;
                  gz -= dz * 0.55;
                }
              }
            }
          }
          nx = gx;
          ny = gy;
          nz = gz;
        }

        if (nx === 0 && ny === 0 && nz === 0) nz = 1;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;

        const ndotl = nx * lxDir + ny * lyDir + nz * lzDir;
        const aoTerm = (bakedAo[vIdx] / 255) * 0.42;
        const heightLift = (iz / Math.max(1, sz)) * 0.14;
        const micro =
          ramp.kind === 'wood' || ramp.kind === 'foliage' || ramp.kind === 'matte'
            ? ((((vx * 73 ^ vy * 151 ^ iz * 283) & 7) - 3.5) / 3.5) * 0.028
            : 0;

        const sideExposed = xp === 0 || xm === 0 || yp === 0 || ym === 0;
        const isLitBevelRidge = zp === 0 && sideExposed && ndotl > 0.34 && aoTerm < 0.18;

        if (rs >= 2) {
          // 12-band smooth Oklab miniature figurine shading + glossy ceramic/metal Blinn-Phong sheen!
          const ndoth = Math.max(0, nx * hx + ny * hy + nz * hz);
          const specPower = ramp.kind === 'ceramic' ? 14 : ramp.kind === 'metal' ? 10 : 0;
          const specBoost = specPower > 0 ? Math.pow(ndoth, specPower) * (ramp.kind === 'metal' ? 0.45 : 0.38) : 0;
          let lit = ndotl * 0.54 + 0.52 + heightLift - aoTerm + micro + specBoost;
          if (isLitBevelRidge) lit = Math.max(lit, 0.92);
          if (ramp.translucent && (ndotl < -0.1 || (zp === 0 && iz > sz * 0.44))) {
            color[idx] = ramp.figurineLevels[10];
          } else {
            const band = Math.max(0, Math.min(11, Math.round(lit * 11)));
            color[idx] = ramp.figurineLevels[band];
          }
          flags[idx] = ramp.translucent ? 2 : 0;
        } else {
          let levelIdx: number;
          if (isLitBevelRidge) {
            levelIdx = 6;
          } else if (ramp.translucent && (ndotl < -0.1 || (zp === 0 && iz > sz * 0.42))) {
            levelIdx = ndotl > 0.28 ? 4 : 5;
          } else if ((ramp.kind === 'ceramic' || ramp.kind === 'metal') && ndotl > 0.72 && aoTerm < 0.16) {
            levelIdx = 5;
          } else {
            const lit = ndotl * 0.56 + 0.52 + heightLift - aoTerm + micro;
            if (lit < 0.22) levelIdx = 0;
            else if (lit < 0.42) levelIdx = 1;
            else if (lit < 0.62) levelIdx = 2;
            else if (lit < 0.8) levelIdx = 3;
            else levelIdx = 4;
          }
          color[idx] = ramp.levels[levelIdx];
          flags[idx] = ramp.translucent ? 2 : 0;
        }
      }
    }
  }

  const shadowMaskW = Math.ceil(sx / 2);
  const shadowMaskH = Math.ceil(sy / 2);
  const shadowHeight = new Uint8Array(shadowMaskW * shadowMaskH);
  let maxShadowH = 0;
  for (let y = 0; y < shadowMaskH; y += 1) {
    const vy = Math.min(sy - 1, y * 2);
    for (let x = 0; x < shadowMaskW; x += 1) {
      const vx = Math.min(sx - 1, x * 2);
      for (let z = sz - 1; z >= 0; z -= 1) {
        if (data[(z * sy + vy) * sx + vx] !== 0) {
          const hVal = z + 1;
          shadowHeight[y * shadowMaskW + x] = hVal;
          if (hVal > maxShadowH) maxShadowH = hVal;
          break;
        }
      }
    }
  }

  return {
    w,
    h,
    anchorX,
    anchorY,
    renderScale: rs,
    color,
    depth,
    flags,
    crease,
    shadowMaskW,
    shadowMaskH,
    shadowHeight,
    maxShadowH,
  };
}

/**
 * Full-Scene 1× Pixel Framebuffer with Unified Depth Buffer + Entity ID Buffer
 * + Per-Pixel Sel-Out Crease Buffer + CPU Directional Cast Shadows!
 */
export class VoxelFrameBuffer {
  readonly width: number;
  readonly height: number;
  readonly imageData: ImageData;
  readonly color: Uint32Array;
  readonly depth: Float32Array;
  readonly entityId: Int16Array;
  readonly flags: Uint8Array;
  readonly crease: Uint32Array;
  private readonly postScratch: Uint32Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    const size = width * height;
    this.imageData =
      typeof ImageData !== 'undefined'
        ? new ImageData(width, height)
        : ({ width, height, data: new Uint8ClampedArray(size * 4) } as ImageData);
    this.color = new Uint32Array(this.imageData.data.buffer);
    this.depth = new Float32Array(size);
    this.entityId = new Int16Array(size);
    this.flags = new Uint8Array(size);
    this.crease = new Uint32Array(size);
    this.postScratch = new Uint32Array(size);
  }

  clear(bgAbgr: number): void {
    this.color.fill(bgAbgr);
    this.depth.fill(NEG_INF);
    this.entityId.fill(-1);
    this.flags.fill(0);
    this.crease.fill(0);
  }

  /** Fast SIMD-backed snapshot copy for static architecture caching (floor + walls + plinth). */
  copyFrom(src: VoxelFrameBuffer): void {
    this.color.set(src.color);
    this.depth.set(src.depth);
    this.entityId.set(src.entityId);
    this.flags.set(src.flags);
    this.crease.set(src.crease);
  }

  /**
   * Copy ONLY a small dirty rectangle `[minX..maxX, minY..maxY]` from `src` into `this`!
   * Key to True 1080p @ 60 FPS on pure CPU: restores only ~3% of the 2M-pixel screen per frame!
   */
  copyRectFrom(src: VoxelFrameBuffer, rect: PixelBounds): void {
    const w = this.width;
    const h = this.height;
    const x0 = Math.max(0, rect.minX);
    const x1 = Math.min(w - 1, rect.maxX);
    const y0 = Math.max(0, rect.minY);
    const y1 = Math.min(h - 1, rect.maxY);
    if (x0 > x1 || y0 > y1) return;
    const span = x1 - x0 + 1;

    for (let y = y0; y <= y1; y += 1) {
      const start = y * w + x0;
      const end = start + span;
      this.color.set(src.color.subarray(start, end), start);
      this.depth.set(src.depth.subarray(start, end), start);
      this.entityId.set(src.entityId.subarray(start, end), start);
      this.flags.set(src.flags.subarray(start, end), start);
      this.crease.set(src.crease.subarray(start, end), start);
    }
  }

  /** Copy ONLY color pixels of a dirty rect (used to restore clean post-processed static halo). */
  copyColorRectFrom(srcColor: Uint32Array, rect: PixelBounds): void {
    const w = this.width;
    const h = this.height;
    const x0 = Math.max(0, rect.minX);
    const x1 = Math.min(w - 1, rect.maxX);
    const y0 = Math.max(0, rect.minY);
    const y1 = Math.min(h - 1, rect.maxY);
    if (x0 > x1 || y0 > y1) return;
    const span = x1 - x0 + 1;
    for (let y = y0; y <= y1; y += 1) {
      const start = y * w + x0;
      this.color.set(srcColor.subarray(start, start + span), start);
    }
  }

  /** Fast dirty-rect Sel-Out outline & crease post-pass (copies ONLY the bounded rect, zero full-buffer memcpy!). */
  applyDepthOutlineAndCreaseInRect(
    outlineAbgr: number,
    creaseThreshold: number,
    hoveredEntityId: number,
    selectedEntityId: number,
    hoverOutlineAbgr: number,
    selectOutlineAbgr: number,
    bounds: PixelBounds,
  ): void {
    const w = this.width;
    const h = this.height;
    const color = this.color;
    const depth = this.depth;
    const ent = this.entityId;
    const flags = this.flags;
    const crease = this.crease;
    const out = this.postScratch;

    const y0 = Math.max(1, bounds.minY);
    const y1 = Math.min(h - 2, bounds.maxY);
    const x0 = Math.max(1, bounds.minX);
    const x1 = Math.min(w - 2, bounds.maxX);
    if (x0 > x1 || y0 > y1) return;
    const span = x1 - x0 + 1;

    for (let y = y0; y <= y1; y += 1) {
      const row = y * w;
      for (let x = x0; x <= x1; x += 1) {
        const i = row + x;
        const d = depth[i];
        const e = ent[i];

        if (d <= NEG_INF * 0.5) {
          const nU = depth[i - w];
          const nD = depth[i + w];
          const nL = depth[i - 1];
          const nR = depth[i + 1];
          if (nU > NEG_INF * 0.5 || nD > NEG_INF * 0.5 || nL > NEG_INF * 0.5 || nR > NEG_INF * 0.5) {
            const nearSel =
              selectedEntityId >= 0 &&
              (ent[i - w] === selectedEntityId ||
                ent[i + w] === selectedEntityId ||
                ent[i - 1] === selectedEntityId ||
                ent[i + 1] === selectedEntityId);
            const nearHov =
              hoveredEntityId >= 0 &&
              (ent[i - w] === hoveredEntityId ||
                ent[i + w] === hoveredEntityId ||
                ent[i - 1] === hoveredEntityId ||
                ent[i + 1] === hoveredEntityId);
            out[i] = nearSel ? selectOutlineAbgr : nearHov ? hoverOutlineAbgr : outlineAbgr;
          } else {
            out[i] = color[i];
          }
          continue;
        }

        if ((flags[i] & 1) !== 0) {
          out[i] = color[i];
          continue;
        }

        if (e >= 0 && (e === selectedEntityId || e === hoveredEntityId)) {
          if (ent[i - w] !== e || ent[i + w] !== e || ent[i - 1] !== e || ent[i + 1] !== e) {
            out[i] = e === selectedEntityId ? selectOutlineAbgr : hoverOutlineAbgr;
            continue;
          }
        }

        const dU = depth[i - w];
        const dD = depth[i + w];
        const dL = depth[i - 1];
        const dR = depth[i + 1];

        const jump =
          d - dU > creaseThreshold ||
          d - dD > creaseThreshold ||
          d - dL > creaseThreshold ||
          d - dR > creaseThreshold;

        const objEdge =
          e >= 10 &&
          ((ent[i + w] !== e && d > dD + 1.8) ||
            (ent[i + 1] !== e && d > dR + 1.8) ||
            (ent[i - 1] !== e && d > dL + 1.8) ||
            (ent[i - w] !== e && d > dU + 1.8));

        if (objEdge) {
          out[i] = crease[i] !== 0 ? darkenAbgr(crease[i], 0.78, 8) : darkenAbgr(color[i], 0.44, 8);
        } else if (jump) {
          out[i] = crease[i] !== 0 ? crease[i] : selOutCreaseAbgr(color[i]);
        } else {
          out[i] = color[i];
        }
      }
    }

    // Write ONLY the dirty span back into color — zero full-buffer memcpy!
    for (let y = y0; y <= y1; y += 1) {
      const start = y * w + x0;
      color.set(out.subarray(start, start + span), start);
    }
  }

  blitStamp(
    stamp: VoxelSpriteStamp,
    screenX: number,
    screenY: number,
    baseDepth: number,
    entityId: number,
  ): void {
    const startX = Math.round(screenX) - stamp.anchorX;
    const startY = Math.round(screenY) - stamp.anchorY;
    const sw = stamp.w;
    const sh = stamp.h;
    const fw = this.width;
    const fh = this.height;

    const minX = Math.max(0, -startX);
    const maxX = Math.min(sw, fw - startX);
    const minY = Math.max(0, -startY);
    const maxY = Math.min(sh, fh - startY);
    if (minX >= maxX || minY >= maxY) return;

    const sColor = stamp.color;
    const sDepth = stamp.depth;
    const sFlags = stamp.flags;
    const sCrease = stamp.crease;
    const dColor = this.color;
    const dDepth = this.depth;
    const dEnt = this.entityId;
    const dFlags = this.flags;
    const dCrease = this.crease;

    for (let sy = minY; sy < maxY; sy += 1) {
      const sRow = sy * sw;
      const dRow = (startY + sy) * fw + startX;
      for (let sx = minX; sx < maxX; sx += 1) {
        const si = sRow + sx;
        const c = sColor[si];
        if (c === 0) continue;
        const z = sDepth[si] + baseDepth;
        const di = dRow + sx;
        if (z > dDepth[di]) {
          dDepth[di] = z;
          dColor[di] = c;
          dEnt[di] = entityId;
          dFlags[di] = sFlags[si];
          dCrease[di] = sCrease[si];
        }
      }
    }
  }

  /**
   * Stamp a real CPU angled cast shadow silhouette from a VoxelSpriteStamp onto floor pixels (`entityId === 0`),
   * feathered softly with a 4x4 Bayer pixel dither!
   */
  stampDirectionalShadow(
    stamp: VoxelSpriteStamp,
    worldX: number,
    worldY: number,
    objYaw: number,
    worldToVirtual: (wx: number, wy: number, wz: number) => { vx: number; vy: number },
    shadowDirX = 0.48,
    shadowDirY = 0.56,
    strength = 0.72,
  ): void {
    const mw = stamp.shadowMaskW;
    const mh = stamp.shadowMaskH;
    const sh = stamp.shadowHeight;
    const halfX = mw;
    const halfY = mh;
    const cosO = Math.cos(objYaw);
    const sinO = Math.sin(objYaw);
    const fw = this.width;
    const fh = this.height;
    const ent = this.entityId;
    const col = this.color;

    for (let my = 0; my < mh; my += 1) {
      const ly = my * 2 - halfY;
      for (let mx = 0; mx < mw; mx += 1) {
        const hVal = sh[my * mw + mx];
        if (hVal === 0) continue;
        const lx = mx * 2 - halfX;
        const wxBase = worldX + lx * cosO - ly * sinO;
        const wyBase = worldY + lx * sinO + ly * cosO;

        // Cast 2 shadow samples (mid-height and top-height) along the angled light ray onto the floor!
        const dotRad = stamp.renderScale >= 2 ? 2 : 1;
        for (let k = 1; k <= 2; k += 1) {
          const castDist = hVal * 0.24 * k;
          const p = worldToVirtual(wxBase + shadowDirX * castDist, wyBase + shadowDirY * castDist, 0);
          const cx = Math.round(p.vx);
          const cy = Math.round(p.vy);
          for (let dy = 0; dy <= dotRad; dy += 1) {
            const py = cy + dy;
            if (py < 1 || py >= fh - 1) continue;
            const row = py * fw;
            for (let dx = 0; dx <= dotRad; dx += 1) {
              const px = cx + dx;
              if (px < 1 || px >= fw - 1) continue;
              const i = row + px;
              if (ent[i] !== 0) continue;
              if (k === 2 && BAYER_4X4[((py & 3) << 2) | (px & 3)] < 6) continue;
              if ((this.flags[i] & 4) !== 0) continue;
              col[i] = darkenAbgr(col[i], k === 1 ? strength : Math.min(0.86, strength + 0.1), 5);
              this.flags[i] |= 4;
            }
          }
        }
      }
    }
  }

  /**
   * Hi-Bit Post-Processing Pass:
   *   1. Crisp 1px outer silhouette outline around empty background pixels bordering geometry.
   *   2. Hue-Adaptive Sel-Out Internal Creases: uses pre-computed Oklab per-material `crease` color
   *      (or `selOutCreaseAbgr` fallback) whenever depth jumps across edges or distinct objects!
   */
  applyDepthOutlineAndCrease(
    outlineAbgr: number,
    creaseThreshold = 5.4,
    hoveredEntityId = -1,
    selectedEntityId = -1,
    hoverOutlineAbgr = 0xff76cff5,
    selectOutlineAbgr = 0xfff8bd38,
    bounds?: { minX: number; maxX: number; minY: number; maxY: number },
  ): void {
    const w = this.width;
    const h = this.height;
    const color = this.color;
    const depth = this.depth;
    const ent = this.entityId;
    const flags = this.flags;
    const crease = this.crease;
    const out = this.postScratch;

    const y0 = bounds ? Math.max(1, bounds.minY) : 1;
    const y1 = bounds ? Math.min(h - 2, bounds.maxY) : h - 2;
    const x0 = bounds ? Math.max(1, bounds.minX) : 1;
    const x1 = bounds ? Math.min(w - 2, bounds.maxX) : w - 2;

    out.set(color);

    for (let y = y0; y <= y1; y += 1) {
      const row = y * w;
      for (let x = x0; x <= x1; x += 1) {
        const i = row + x;
        const d = depth[i];
        const e = ent[i];

        if (d <= NEG_INF * 0.5) {
          const nU = depth[i - w];
          const nD = depth[i + w];
          const nL = depth[i - 1];
          const nR = depth[i + 1];
          if (nU > NEG_INF * 0.5 || nD > NEG_INF * 0.5 || nL > NEG_INF * 0.5 || nR > NEG_INF * 0.5) {
            const nearSel =
              selectedEntityId >= 0 &&
              (ent[i - w] === selectedEntityId ||
                ent[i + w] === selectedEntityId ||
                ent[i - 1] === selectedEntityId ||
                ent[i + 1] === selectedEntityId);
            const nearHov =
              hoveredEntityId >= 0 &&
              (ent[i - w] === hoveredEntityId ||
                ent[i + w] === hoveredEntityId ||
                ent[i - 1] === hoveredEntityId ||
                ent[i + 1] === hoveredEntityId);
            out[i] = nearSel ? selectOutlineAbgr : nearHov ? hoverOutlineAbgr : outlineAbgr;
          }
          continue;
        }

        if ((flags[i] & 1) !== 0) continue;

        if (e >= 0 && (e === selectedEntityId || e === hoveredEntityId)) {
          if (
            ent[i - w] !== e ||
            ent[i + w] !== e ||
            ent[i - 1] !== e ||
            ent[i + 1] !== e
          ) {
            out[i] = e === selectedEntityId ? selectOutlineAbgr : hoverOutlineAbgr;
            continue;
          }
        }

        const dU = depth[i - w];
        const dD = depth[i + w];
        const dL = depth[i - 1];
        const dR = depth[i + 1];

        const jump =
          d - dU > creaseThreshold ||
          d - dD > creaseThreshold ||
          d - dL > creaseThreshold ||
          d - dR > creaseThreshold;

        const objEdge =
          e >= 10 &&
          ((ent[i + w] !== e && d > dD + 1.6) ||
            (ent[i + 1] !== e && d > dR + 1.6) ||
            (ent[i - 1] !== e && d > dL + 1.6) ||
            (ent[i - w] !== e && d > dU + 1.6));

        if (objEdge) {
          // Crisp Sel-Out dark contour for interactive 3D props/characters against the floor
          out[i] = crease[i] !== 0 ? darkenAbgr(crease[i], 0.78, 8) : darkenAbgr(color[i], 0.44, 8);
        } else if (jump) {
          // Soft Hue-Adaptive Sel-Out internal crease (green leaves crease to deep jade, ceramic to slate-lavender!)
          out[i] = crease[i] !== 0 ? crease[i] : selOutCreaseAbgr(color[i]);
        }
      }
    }

    color.set(out);
  }
}
