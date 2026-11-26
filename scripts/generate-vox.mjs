/**
 * Generates Ultra-HD genuine MagicaVoxel v150 `.vox` binary assets under `assets/vox/`
 * AND emits `src/engine/voxel/builtin-vox.ts` for zero-fetch single-bundle DSH loading.
 *
 * Ultra-HD Voxel Resolution:
 *   - lucky-cat.vox:      34 × 30 × 42 (porcelain Maneki-Neko with embossed Koban coin,
 *                         jingle bell slit, 3 pink toe beans, whiskers & velvet tasseled cushion!)
 *   - monstera-hero.vox:  36 × 36 × 44 (glazed terracotta pot + saucer + 7 sculpted veined
 *                         fenestrated leaves with backlit emerald translucency!)
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VoxelVolume } from '../src/engine/voxel/rasterizer.ts';
import { serializeVoxVolume } from '../src/engine/voxel/vox.ts';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const voxDir = path.join(rootDir, 'assets', 'vox');
const outTsPath = path.join(rootDir, 'src', 'engine', 'voxel', 'builtin-vox.ts');

/**
 * Ultra-HD Ceramic Chinese Lucky Cat (招财猫 · Maneki-Neko, 34×30×42, facing +Y front).
 */
function sculptLuckyCatUltra(waveUp) {
  const v = new VoxelVolume(34, 30, 42);
  const cushion = v.mat('#991b1b', { kind: 'matte' });
  const cushionTop = v.mat('#dc2626', { kind: 'matte' });
  const gold = v.mat('#f59e0b', { kind: 'metal' });
  const goldBright = v.mat('#fde047', { kind: 'emissive' });
  const ivory = v.mat('#fbf8f1', { kind: 'ceramic' });
  const ivoryWarm = v.mat('#efe5d5', { kind: 'ceramic' });
  const calicoOrange = v.mat('#ea580c', { kind: 'ceramic' });
  const calicoDark = v.mat('#292524', { kind: 'ceramic' });
  const collarRed = v.mat('#dc2626', { kind: 'ceramic' });
  const pink = v.mat('#fb7185', { kind: 'ceramic' });
  const blush = v.mat('#fda4af', { kind: 'ceramic' });
  const eyeInk = v.mat('#1c1917', { kind: 'ceramic' });
  const coinInk = v.mat('#9a3412', { kind: 'metal' });

  // 1. Plush Embroidered Red & Gold Silk Cushion (z: 0..5) + Sculpted Corner Tassels
  v.fillBox(3, 3, 0, 28, 24, 4, cushion);
  v.fillBox(4, 4, 3, 26, 22, 3, cushionTop);
  // Gold embroidered filigree trim around cushion edge
  for (let x = 5; x <= 28; x += 3) {
    v.fillBox(x, 3, 3, 2, 1, 1, gold);
    v.fillBox(x, 26, 3, 2, 1, 1, gold);
  }
  for (let y = 5; y <= 24; y += 3) {
    v.fillBox(3, y, 3, 1, 2, 1, gold);
    v.fillBox(30, y, 3, 1, 2, 1, gold);
  }
  // 4 hanging golden corner tassels
  for (const [tx, ty] of [
    [1, 1],
    [30, 1],
    [1, 26],
    [30, 26],
  ]) {
    v.fillBox(tx, ty, 0, 3, 3, 3, gold);
    v.set(tx + 1, ty + 1, 3, goldBright);
  }

  // 2. Smooth Glossy Ivory Porcelain Body (z: 5..23)
  v.fillEllipsoid(17, 15, 14.2, 9.6, 8.2, 9.6, ivory);
  // Tucked cute sitting paws on cushion front (+Y)
  v.fillEllipsoid(12, 22, 7.0, 3.2, 3.2, 2.4, ivoryWarm);
  v.fillEllipsoid(22, 22, 7.0, 3.2, 3.2, 2.4, ivoryWarm);
  // Soft toe lines on sitting paws
  v.set(11, 25, 6, eyeInk);
  v.set(13, 25, 6, eyeInk);
  v.set(21, 25, 6, eyeInk);
  v.set(23, 25, 6, eyeInk);

  // Calico spots on back & flanks
  v.fillEllipsoid(11, 9.5, 15, 4.2, 3.2, 4.4, calicoOrange);
  v.fillEllipsoid(23, 10.5, 12.5, 3.6, 3.0, 3.6, calicoDark);

  // 3. Red Silk Bib / Collar + Gleaming Round Golden Jingle Bell (z: 19..22)
  v.fillCylinder(17, 15, 20, 3, 8.3, 7.2, collarRed, 2.2);
  // Front decorative bib triangle with gold trim
  v.fillBox(13, 21, 17, 8, 3, 4, collarRed);
  v.fillBox(14, 22, 16, 6, 2, 1, gold);
  // 3D Round Golden Jingle Bell with dark acoustic slit!
  v.fillEllipsoid(17, 24, 18.2, 2.2, 1.8, 2.2, goldBright);
  v.fillBox(16, 25, 17, 2, 1, 1, coinInk);

  // 4. Right Arm clutching Embossed Golden Koban Coin ("千万两")!
  v.fillEllipsoid(23.5, 18.5, 14.5, 3.2, 3.8, 3.6, ivory);
  // Oval Golden Koban Coin resting on belly (+Y = 23..25)
  v.fillBox(16, 23, 8, 7, 2, 9, gold);
  v.fillBox(17, 24, 9, 5, 1, 7, goldBright);
  // Embossed red kanji strokes on the golden coin
  v.fillBox(18, 24, 14, 3, 1, 1, coinInk);
  v.fillBox(19, 24, 10, 1, 1, 5, coinInk);
  v.fillBox(18, 24, 11, 3, 1, 1, coinInk);

  // 5. Iconic Raised Beckoning Left Paw (招财爪! x: 5..10) with 3 Pink Toe Beans!
  const pawLift = waveUp ? 3 : 0;
  const pawFwd = waveUp ? 2 : 0;
  v.fillBox(6, 15 + pawFwd, 16, 5, 5, 11 + pawLift, ivory);
  v.fillEllipsoid(8.5, 18.5 + pawFwd, 27.5 + pawLift, 3.2, 3.0, 3.2, ivory);
  // Central pink paw pad + 3 tiny toe beans facing +Y front!
  v.fillBox(7, 21 + pawFwd, 26 + pawLift, 3, 1, 2, pink);
  v.set(7, 21 + pawFwd, 29 + pawLift, pink);
  v.set(8, 21 + pawFwd, 29 + pawLift, pink);
  v.set(10, 21 + pawFwd, 29 + pawLift, pink);

  // 6. Big Smooth Porcelain Head (z: 22..36)
  v.fillEllipsoid(17, 15, 29.2, 9.2, 8.0, 7.4, ivory);
  // Calico ginger + charcoal forehead patches
  v.fillEllipsoid(11.5, 14.5, 34.5, 4.4, 3.6, 2.8, calicoOrange);
  v.fillEllipsoid(22.5, 13.0, 34.0, 3.6, 3.2, 2.4, calicoDark);

  // Sculpted Triangular Perky Ears (z: 34..41) with Coral Inner Ears!
  // Left ear
  v.fillBox(8, 13, 33, 6, 4, 4, ivory);
  v.fillBox(9, 13, 37, 4, 3, 3, calicoOrange);
  v.fillBox(10, 14, 40, 2, 2, 2, calicoOrange);
  v.fillBox(10, 16, 35, 3, 1, 3, pink);
  // Right ear
  v.fillBox(20, 13, 33, 6, 4, 4, ivory);
  v.fillBox(21, 13, 37, 4, 3, 3, calicoDark);
  v.fillBox(22, 14, 40, 2, 2, 2, calicoDark);
  v.fillBox(21, 16, 35, 3, 1, 3, pink);

  // Expressive Happy Curved Crescent Eyes (^ ^) on front face (y = 22..23)
  for (const [ex, ez] of [
    [11, 29],
    [12, 30],
    [13, 30],
    [14, 29],
    [20, 29],
    [21, 30],
    [22, 30],
    [23, 29],
  ]) {
    v.set(ex, 22, ez, eyeInk);
    v.set(ex, 23, ez, eyeInk);
  }

  // Cute coral triangle nose, curved ω smile, and rosy blush cheeks
  v.fillBox(16, 23, 27, 2, 1, 2, pink);
  v.set(15, 23, 26, eyeInk);
  v.set(18, 23, 26, eyeInk);
  v.set(14, 23, 27, eyeInk);
  v.set(19, 23, 27, eyeInk);
  v.fillBox(9, 22, 26, 3, 1, 2, blush);
  v.fillBox(22, 22, 26, 3, 1, 2, blush);

  // Delicate dark side whiskers
  for (const wz of [26, 28]) {
    v.fillBox(7, 20, wz, 2, 1, 1, eyeInk);
    v.fillBox(25, 20, wz, 2, 1, 1, eyeInk);
  }

  // Curled lucky tail wrapping up the back (-Y)
  v.fillBox(15, 6, 6, 5, 3, 3, ivory);
  v.fillBox(19, 4, 7, 3, 3, 6, calicoOrange);
  v.fillBox(19, 5, 13, 3, 3, 4, ivory);
  v.fillBox(18, 6, 16, 3, 2, 2, calicoDark);

  return v;
}

/**
 * Ultra-HD Perforated Monstera Plant (36×36×44) — tribute to fofr.ai/monstera-pixel-to-3d!
 */
function sculptMonsteraUltra(sway) {
  const v = new VoxelVolume(36, 36, 44);
  const saucer = v.mat('#9c4428', { kind: 'ceramic' });
  const terra = v.mat('#c86442', { kind: 'ceramic' });
  const terraBand = v.mat('#a84d30', { kind: 'ceramic' });
  const terraRim = v.mat('#e58b67', { kind: 'ceramic' });
  const soil = v.mat('#38231a', { kind: 'matte' });
  const pebble = v.mat('#78716c', { kind: 'matte' });
  const stem = v.mat('#1d6e3f', { kind: 'foliage' });
  const vein = v.mat('#155731', { kind: 'foliage' });
  const leaf = v.mat('#2da85f', { kind: 'foliage', translucent: true });
  const leafTip = v.mat('#52dc82', { kind: 'foliage', translucent: true });

  // Terracotta saucer dish + tapered hollow pot (z: 0..15)
  v.fillCylinder(18, 18, 0, 2, 8.8, 8.8, saucer);
  v.fillCylinder(18, 18, 2, 4, 7.2, 7.2, terra);
  v.fillCylinder(18, 18, 6, 3, 8.0, 8.0, terraBand, 2.0);
  v.fillCylinder(18, 18, 9, 3, 8.8, 8.8, terra, 2.2);
  v.fillCylinder(18, 18, 12, 3, 9.6, 9.6, terraRim, 2.4);
  // Recessed dark potting soil + tiny pebbles
  v.fillCylinder(18, 18, 3, 9, 6.4, 6.4, soil);
  v.set(15, 20, 12, pebble);
  v.set(21, 16, 12, pebble);
  v.set(19, 21, 12, pebble);

  const drawLeaf = (angle, reach, baseZ, leafSize) => {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const pa = -sa;
    const pb = ca;

    // Graceful arching thick stem
    for (let t = 0; t <= 14; t += 1) {
      const f = t / 14;
      const sx = 18 + ca * reach * 0.54 * f + sway * f * 0.8;
      const sy = 18 + sa * reach * 0.54 * f;
      const sz = 11 + (baseZ - 11) * Math.sin(f * Math.PI * 0.55);
      v.fillBox(Math.round(sx), Math.round(sy), Math.round(sz), 2, 2, 2, stem);
    }

    const tipX = 18 + ca * reach + sway;
    const tipY = 18 + sa * reach;
    for (let u = -leafSize; u <= leafSize; u += 1) {
      const uNorm = u / leafSize;
      const halfW = Math.round(leafSize * 0.88 * Math.sqrt(Math.max(0, 1 - uNorm * uNorm * 0.84)));
      const archZ = baseZ + Math.round((1 - uNorm * uNorm) * 3.5 - uNorm * 2.2);
      for (let w = -halfW; w <= halfW; w += 1) {
        const absW = Math.abs(w);
        // Sculpted symmetric Monstera fenestration slits & holes!
        if ((u === -3 || u === 0 || u === 3) && absW >= 2 && absW <= halfW - 1) continue;
        if (u === -1 && absW === 4) continue;
        if (u === 2 && absW === 3) continue;
        // Heart-shaped base notch
        if (u <= -leafSize + 1 && absW <= 1) continue;

        const lx = Math.round(tipX + ca * u + pa * w);
        const ly = Math.round(tipY + sa * u + pb * w);
        const isVein = absW === 0 || (Math.abs(u) % 3 === 1 && absW <= 3);
        const mat = isVein ? vein : u > 2 || absW >= halfW - 1 ? leafTip : leaf;
        v.set(lx, ly, archZ, mat);
        if (absW === 0) v.set(lx, ly, archZ - 1, stem);
      }
    }
  };

  drawLeaf(0.2, 9.6, 25, 7);
  drawLeaf(1.15, 10.2, 30, 7);
  drawLeaf(2.15, 9.2, 24, 7);
  drawLeaf(3.2, 9.8, 29, 7);
  drawLeaf(4.25, 9.5, 26, 7);
  drawLeaf(5.25, 8.8, 33, 6);
  drawLeaf(0.7, 6.4, 38, 5);

  return v;
}

async function main() {
  await mkdir(voxDir, { recursive: true });

  const assets = [
    { name: 'lucky-cat', file: 'lucky-cat.vox', vol: sculptLuckyCatUltra(false) },
    { name: 'lucky-cat-wave', file: 'lucky-cat-wave.vox', vol: sculptLuckyCatUltra(true) },
    { name: 'monstera-hero', file: 'monstera-hero.vox', vol: sculptMonsteraUltra(0) },
    { name: 'monstera-hero-sway', file: 'monstera-hero-sway.vox', vol: sculptMonsteraUltra(1) },
  ];

  const entries = [];
  for (const a of assets) {
    const bytes = serializeVoxVolume(a.vol);
    const outFile = path.join(voxDir, a.file);
    await writeFile(outFile, bytes);
    entries.push({ name: a.name, b64: Buffer.from(bytes).toString('base64'), byteLen: bytes.byteLength });
    console.log(`[generate-vox] Wrote ${outFile} (${bytes.byteLength} bytes, ${a.vol.sx}x${a.vol.sy}x${a.vol.sz})`);
  }

  const tsContent = `/**
 * Auto-generated by scripts/generate-vox.mjs from Ultra-HD MagicaVoxel v150 .vox assets in assets/vox/.
 * Decoded at runtime via zero-dependency parseVoxBytes().
 */
import { decodeBase64ToBytes, parseVoxBytes } from './vox.ts';
import type { VoxelVolume } from './rasterizer.ts';

export const BUILTIN_VOX_B64 = {
${entries.map((e) => `  '${e.name}': '${e.b64}',`).join('\n')}
} as const;

export type BuiltinVoxName = keyof typeof BUILTIN_VOX_B64;

const parsedCache = new Map<BuiltinVoxName, VoxelVolume>();

export function loadBuiltinVox(name: BuiltinVoxName): VoxelVolume {
  const hit = parsedCache.get(name);
  if (hit) return hit;
  const bytes = decodeBase64ToBytes(BUILTIN_VOX_B64[name]);
  const isMonstera = name.startsWith('monstera');
  const isLuckyCat = name.startsWith('lucky-cat');

  const vol = parseVoxBytes(bytes, {
    defaultKind: isLuckyCat ? 'ceramic' : 'matte',
    classifyMaterial: (r, g, b) => {
      if (isMonstera) {
        if (g > r + 18 && g > b + 12) return { kind: 'foliage', translucent: true };
        if (r > 140 && g > 60 && b < 110) return { kind: 'ceramic' };
      }
      if (isLuckyCat) {
        if (r > 240 && g > 210 && b < 110) return { kind: 'emissive', emissive: true };
        if (r > 220 && g > 140 && b < 40) return { kind: 'metal' };
        if (r > 140 && g < 45 && b < 45) return { kind: 'matte' };
        return { kind: 'ceramic' };
      }
      return { kind: 'matte' };
    },
  });
  parsedCache.set(name, vol);
  return vol;
}
`;

  await writeFile(outTsPath, tsContent, 'utf8');
  console.log(`[generate-vox] Generated ${outTsPath}`);
}

await main();
