/**
 * Zero-dependency Standard MagicaVoxel `.vox` (v150) Binary Parser & Writer.
 *
 * Implements the official ephtracy MagicaVoxel RIFF chunk spec:
 *   Header: 'VOX ' + uint32 version (150)
 *   Chunks: MAIN, SIZE (sx, sy, sz), XYZI (numVoxels + [x, y, z, colorIndex]), RGBA (256 palette)
 *
 * Works identically in Node.js (asset generation scripts) and Browser (runtime loading & drag-and-drop).
 */
import { hexToRgb, rgbToHex, type VoxelMaterialKind } from './oklab.ts';
import { VoxelVolume } from './rasterizer.ts';

function readAscii4(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  );
}

function writeAscii4(view: DataView, offset: number, tag: string): void {
  for (let i = 0; i < 4; i += 1) {
    view.setUint8(offset + i, tag.charCodeAt(i) & 0xff);
  }
}

/** Fallback default palette (256 entries) when a `.vox` omits an explicit RGBA chunk. */
function defaultVoxColor(colorIndex: number): [number, number, number] {
  // Compact pleasant retro spectrum fallback for indices 1..255
  const h = ((colorIndex * 37) % 360) / 60;
  const x = 1 - Math.abs((h % 2) - 1);
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 1) [r, g, b] = [1, x, 0];
  else if (h < 2) [r, g, b] = [x, 1, 0];
  else if (h < 3) [r, g, b] = [0, 1, x];
  else if (h < 4) [r, g, b] = [0, x, 1];
  else if (h < 5) [r, g, b] = [x, 0, 1];
  else [r, g, b] = [1, 0, x];
  return [Math.round(60 + r * 180), Math.round(60 + g * 180), Math.round(60 + b * 180)];
}

export interface ParseVoxOptions {
  readonly defaultKind?: VoxelMaterialKind;
  /** Optional classifier mapping palette RGB -> VoxelMaterialKind for rich Oklab material shaders! */
  readonly classifyMaterial?: (r: number, g: number, b: number, colorIndex: number) => {
    kind?: VoxelMaterialKind;
    emissive?: boolean;
    translucent?: boolean;
  };
}

/**
 * Parse a standard MagicaVoxel `.vox` binary buffer into our CPU `VoxelVolume`.
 */
export function parseVoxBytes(bytes: Uint8Array, options?: ParseVoxOptions): VoxelVolume {
  if (bytes.byteLength < 20) {
    throw new Error('Invalid .vox file: buffer too small');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = readAscii4(view, 0);
  if (magic !== 'VOX ') {
    throw new Error(`Invalid .vox magic: expected "VOX ", got "${magic}"`);
  }

  let sx = 0;
  let sy = 0;
  let sz = 0;
  let rawVoxels: Uint8Array | null = null;
  let rgbaPalette: Uint8Array | null = null;

  const parseChunks = (start: number, end: number) => {
    let offset = start;
    while (offset + 12 <= end) {
      const id = readAscii4(view, offset);
      const contentBytes = view.getUint32(offset + 4, true);
      const childrenBytes = view.getUint32(offset + 8, true);
      const contentStart = offset + 12;
      const childrenStart = contentStart + contentBytes;
      const chunkEnd = childrenStart + childrenBytes;
      if (chunkEnd > end) break;

      if (id === 'SIZE' && contentBytes >= 12 && sx === 0) {
        sx = view.getUint32(contentStart, true);
        sy = view.getUint32(contentStart + 4, true);
        sz = view.getUint32(contentStart + 8, true);
      } else if (id === 'XYZI' && contentBytes >= 4 && !rawVoxels) {
        const count = view.getUint32(contentStart, true);
        const expected = Math.min(count * 4, contentBytes - 4);
        rawVoxels = bytes.subarray(contentStart + 4, contentStart + 4 + expected);
      } else if (id === 'RGBA' && contentBytes >= 1024) {
        rgbaPalette = bytes.subarray(contentStart, contentStart + 1024);
      }

      if (childrenBytes > 0) {
        parseChunks(childrenStart, chunkEnd);
      }
      offset = chunkEnd;
    }
  };

  parseChunks(8, bytes.byteLength);

  if (sx <= 0 || sy <= 0 || sz <= 0 || !rawVoxels) {
    throw new Error('Invalid .vox file: missing SIZE or XYZI chunk');
  }

  // Clamp very large user-dropped `.vox` files gracefully to keep CPU rendering blazing fast
  const maxDim = 48;
  const scaleDown = Math.max(1, Math.ceil(Math.max(sx, sy, sz) / maxDim));
  const outSx = Math.max(1, Math.ceil(sx / scaleDown));
  const outSy = Math.max(1, Math.ceil(sy / scaleDown));
  const outSz = Math.max(1, Math.ceil(sz / scaleDown));

  const vol = new VoxelVolume(outSx, outSy, outSz);
  const indexToMat = new Map<number, number>();

  const getMat = (colorIndex: number): number => {
    const hit = indexToMat.get(colorIndex);
    if (hit !== undefined) return hit;
    let r: number;
    let g: number;
    let b: number;
    if (rgbaPalette && colorIndex >= 1 && colorIndex <= 255) {
      const pOff = (colorIndex - 1) * 4;
      r = rgbaPalette[pOff];
      g = rgbaPalette[pOff + 1];
      b = rgbaPalette[pOff + 2];
    } else {
      [r, g, b] = defaultVoxColor(colorIndex);
    }
    const hex = rgbToHex(r, g, b);
    const custom = options?.classifyMaterial?.(r, g, b, colorIndex);
    const matId = vol.mat(hex, {
      kind: custom?.kind ?? options?.defaultKind ?? 'matte',
      emissive: custom?.emissive,
      translucent: custom?.translucent,
    });
    indexToMat.set(colorIndex, matId);
    return matId;
  };

  const voxArr = rawVoxels as Uint8Array;
  for (let i = 0; i + 3 < voxArr.length; i += 4) {
    const x = Math.floor(voxArr[i] / scaleDown);
    const y = Math.floor(voxArr[i + 1] / scaleDown);
    const z = Math.floor(voxArr[i + 2] / scaleDown);
    const cIdx = voxArr[i + 3];
    if (cIdx === 0) continue;
    vol.set(x, y, z, getMat(cIdx));
  }

  return vol;
}

/**
 * Serialize any `VoxelVolume` into a 100% spec-compliant MagicaVoxel v150 `.vox` binary file!
 * Can be opened directly in official MagicaVoxel software or re-loaded via `parseVoxBytes`.
 */
export function serializeVoxVolume(vol: VoxelVolume): Uint8Array {
  // Count solid voxels
  let voxelCount = 0;
  for (let i = 0; i < vol.data.length; i += 1) {
    if (vol.data[i] !== 0) voxelCount += 1;
  }

  const sizeChunkLen = 12 + 12; // header + 3 uint32
  const xyziContentLen = 4 + voxelCount * 4;
  const xyziChunkLen = 12 + xyziContentLen;
  const rgbaChunkLen = 12 + 1024;
  const childrenLen = sizeChunkLen + xyziChunkLen + rgbaChunkLen;
  const totalLen = 8 + 12 + childrenLen;

  const out = new Uint8Array(totalLen);
  const view = new DataView(out.buffer);

  // Header: 'VOX ' + version 150
  writeAscii4(view, 0, 'VOX ');
  view.setUint32(4, 150, true);

  // MAIN chunk
  writeAscii4(view, 8, 'MAIN');
  view.setUint32(12, 0, true);
  view.setUint32(16, childrenLen, true);

  let off = 20;

  // SIZE chunk
  writeAscii4(view, off, 'SIZE');
  view.setUint32(off + 4, 12, true);
  view.setUint32(off + 8, 0, true);
  view.setUint32(off + 12, vol.sx, true);
  view.setUint32(off + 16, vol.sy, true);
  view.setUint32(off + 20, vol.sz, true);
  off += sizeChunkLen;

  // XYZI chunk
  writeAscii4(view, off, 'XYZI');
  view.setUint32(off + 4, xyziContentLen, true);
  view.setUint32(off + 8, 0, true);
  view.setUint32(off + 12, voxelCount, true);
  let vOff = off + 16;
  for (let z = 0; z < vol.sz; z += 1) {
    for (let y = 0; y < vol.sy; y += 1) {
      for (let x = 0; x < vol.sx; x += 1) {
        const m = vol.get(x, y, z);
        if (m === 0) continue;
        out[vOff] = x & 0xff;
        out[vOff + 1] = y & 0xff;
        out[vOff + 2] = z & 0xff;
        out[vOff + 3] = Math.min(255, m);
        vOff += 4;
      }
    }
  }
  off += xyziChunkLen;

  // RGBA chunk (palette indices 1..255 stored at slots 0..254)
  writeAscii4(view, off, 'RGBA');
  view.setUint32(off + 4, 1024, true);
  view.setUint32(off + 8, 0, true);
  const pStart = off + 12;
  for (let i = 1; i < Math.min(256, vol.palette.length); i += 1) {
    const rgb = hexToRgb(vol.palette[i].color);
    const slot = pStart + (i - 1) * 4;
    out[slot] = rgb.r;
    out[slot + 1] = rgb.g;
    out[slot + 2] = rgb.b;
    out[slot + 3] = 255;
  }

  return out;
}

/** Fast browser/Node base64 decoder with zero Node Buffer requirement. */
export function decodeBase64ToBytes(b64: string): Uint8Array {
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}
