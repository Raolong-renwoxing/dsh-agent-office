import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { loadBuiltinVox } from '../src/engine/voxel/builtin-vox.ts';
import {
  buildBarbellRackVolume,
  buildBasketballHoopVolume,
  buildBasketballVolume,
  buildCharacterVolume,
  buildDumbbellRackVolume,
  buildGuildCatVolume,
  buildLuckyCatVolume,
  buildMonsteraVolume,
  buildServerRackVolume,
  buildTreadmillVolume,
  quantizeYawStep,
  VoxelStampCache,
} from '../src/engine/voxel/models.ts';
import {
  buildOklabMaterialRamp,
  hexToAbgr,
  oklabToRgb,
  rgbToOklab,
} from '../src/engine/voxel/oklab.ts';
import { projectVoxelVolume, VoxelFrameBuffer } from '../src/engine/voxel/rasterizer.ts';
import { parseVoxBytes, serializeVoxVolume } from '../src/engine/voxel/vox.ts';

test('Oklab round-trip preserves perceptual RGB accurately and builds 7-level material bevel ramps', () => {
  for (const [r, g, b] of [
    [46, 166, 93],
    [249, 115, 22],
    [29, 112, 184],
    [255, 214, 184],
  ]) {
    const lab = rgbToOklab(r, g, b);
    const back = oklabToRgb(lab.L, lab.a, lab.b);
    assert.ok(Math.abs(back.r - r) <= 1, `R drift: ${r} -> ${back.r}`);
    assert.ok(Math.abs(back.g - g) <= 1, `G drift: ${g} -> ${back.g}`);
    assert.ok(Math.abs(back.b - b) <= 1, `B drift: ${b} -> ${back.b}`);
  }

  const foliage = buildOklabMaterialRamp('#2ea65d', 'dark', { kind: 'foliage', translucent: true });
  assert.equal(foliage.levels.length, 7);
  assert.equal(foliage.translucent, true);
  assert.notEqual(foliage.levels[0], foliage.levels[4]);
  assert.notEqual(foliage.levels[4], foliage.levels[6]); // bevel highlight distinct!

  const ceramic = buildOklabMaterialRamp('#faf7f0', 'light', { kind: 'ceramic' });
  assert.equal(ceramic.kind, 'ceramic');
  assert.notEqual(ceramic.creaseShade, ceramic.levels[2]);
});

test('MagicaVoxel .vox parser & writer round-trips accurately and loads real assets/vox/*.vox files', async () => {
  // 1. Parse real disk `.vox` binaries exported by scripts/generate-vox.mjs
  const luckyDisk = await readFile(path.resolve('assets/vox/lucky-cat.vox'));
  const parsedLucky = parseVoxBytes(new Uint8Array(luckyDisk), { defaultKind: 'ceramic' });
  assert.equal(parsedLucky.sx, 34);
  assert.equal(parsedLucky.sy, 30);
  assert.equal(parsedLucky.sz, 42);

  const monsteraDisk = await readFile(path.resolve('assets/vox/monstera-hero.vox'));
  const parsedMonstera = parseVoxBytes(new Uint8Array(monsteraDisk));
  assert.equal(parsedMonstera.sx, 36);
  assert.equal(parsedMonstera.sy, 36);
  assert.equal(parsedMonstera.sz, 44);

  // 2. Round-trip serialize -> parse preserves exact voxel count & dimensions
  const original = loadBuiltinVox('lucky-cat');
  const bytes = serializeVoxVolume(original);
  assert.equal(String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]), 'VOX ');
  const roundTrip = parseVoxBytes(bytes);
  assert.equal(roundTrip.sx, original.sx);
  assert.equal(roundTrip.sy, original.sy);
  assert.equal(roundTrip.sz, original.sz);
  const countSolid = (v) => v.data.reduce((n, x) => n + (x !== 0 ? 1 : 0), 0);
  assert.equal(countSolid(roundTrip), countSolid(original));
});

test('Hi-Bit 26-neighbor baked AO, Lucky Cat .vox, Monstera .vox, and 360° characters project cleanly', () => {
  const monstera = buildMonsteraVolume(0);
  const luckyCat = buildLuckyCatVolume(true);
  const charVol = buildCharacterVolume(0, 'walk', 1);
  const catVol = buildGuildCatVolume(true, 1);
  const rackVol = buildServerRackVolume(
    [{ jobId: 'j1', kind: 'shell', label: 'npm test', status: 'running', startedAt: 1000 }],
    0,
  );

  // Verify offline-baked 26-neighbor AO generates genuine crevice variation
  const ao = luckyCat.getBakedAo();
  const maxAo = ao.reduce((m, v) => Math.max(m, v), 0);
  assert.ok(maxAo > 80, `Expected non-trivial 26-neighbor AO crevices, got max=${maxAo}`);

  const countPixels = (s) => s.color.reduce((n, c) => n + (c !== 0 ? 1 : 0), 0);
  assert.ok(countPixels(projectVoxelVolume(charVol, 0, 0.56, 'dark')) > 220);
  assert.ok(countPixels(projectVoxelVolume(luckyCat, -0.35, 0.56, 'dark')) > 240);

  // Verify Monstera .vox preserves translucent backlit leaf voxels across all 8 angles
  for (let i = 0; i < 8; i += 1) {
    const yaw = (i / 8) * Math.PI * 2;
    const s = projectVoxelVolume(monstera, yaw, 0.56, 'dark');
    const translucentCount = s.flags.reduce((n, f) => n + ((f & 2) !== 0 ? 1 : 0), 0);
    assert.ok(translucentCount > 35, `Expected translucent Monstera leaf voxels at yaw=${yaw}, got ${translucentCount}`);
    assert.ok(s.shadowHeight.some((h) => h > 0), 'Expected non-empty directional shadow silhouette');
  }

  assert.ok(countPixels(projectVoxelVolume(catVol, 0.5, 0.56, 'light')) > 60);
  assert.ok(countPixels(projectVoxelVolume(rackVol, -0.4, 0.56, 'dark')) > 140);
});

test('VoxelFrameBuffer handles 3D occlusion, directional cast shadows, O(1) picking, 1px outline, and Sel-Out crease', () => {
  const fb = new VoxelFrameBuffer(96, 96);
  const bg = hexToAbgr('#080a10');
  const floorCol = hexToAbgr('#4a3b34');
  const outline = hexToAbgr('#120d1d');
  fb.clear(bg);

  // Paint a small floor patch (entityId = 0) to verify directional cast shadow darkening!
  for (let y = 46; y < 78; y += 1) {
    for (let x = 28; x < 76; x += 1) {
      const i = y * 96 + x;
      fb.color[i] = floorCol;
      fb.depth[i] = -50;
      fb.entityId[i] = 0;
    }
  }

  const cache = new VoxelStampCache();
  const sBack = cache.getStamp('lucky', () => buildLuckyCatVolume(false), 0.4, 0, 0.56, 'dark');
  const sFront = cache.getStamp('char', () => buildCharacterVolume(1, 'idle', 0), 0.4, 0, 0.56, 'dark');

  fb.stampDirectionalShadow(sBack, 0, 0, 0, (wx, wy) => ({ vx: 48 + wx, vy: 58 + wy * 0.55 }));
  let shadowedFloorPixels = 0;
  for (let i = 0; i < fb.color.length; i += 1) {
    if (fb.entityId[i] === 0 && fb.color[i] !== floorCol) shadowedFloorPixels += 1;
  }
  assert.ok(shadowedFloorPixels > 12, `Expected directional cast shadow on floor, got ${shadowedFloorPixels}`);

  fb.blitStamp(sBack, 46, 56, 0, 11);
  fb.blitStamp(sFront, 50, 60, 20, 12);

  let seen11 = 0;
  let seen12 = 0;
  for (let i = 0; i < fb.entityId.length; i += 1) {
    if (fb.entityId[i] === 11) seen11 += 1;
    if (fb.entityId[i] === 12) seen12 += 1;
  }
  assert.ok(seen11 > 0 && seen12 > 0);

  fb.applyDepthOutlineAndCrease(outline, 5.0, 12, -1);
  let outlinePixels = 0;
  for (let i = 0; i < fb.color.length; i += 1) {
    if (fb.entityId[i] === -1 && fb.color[i] === outline) outlinePixels += 1;
  }
  assert.ok(outlinePixels > 30, `Expected crisp 1px outer silhouette outline, got ${outlinePixels}`);
  assert.equal(quantizeYawStep(Math.PI * 2), 0);
});

test('True 1080p Miniature 3D Figurine Mode (renderScale=2) + seamless dirty-rect post-pass parity', () => {
  // 1. Verify 12-band smooth Oklab figurine ramp
  const ceramic = buildOklabMaterialRamp('#faf7f0', 'dark', { kind: 'ceramic' });
  assert.equal(ceramic.figurineLevels.length, 12);
  assert.notEqual(ceramic.figurineLevels[0], ceramic.figurineLevels[11]);

  // 2. Verify renderScale=2 projects ~4x pixels with smooth 3x3x3 figurine normals
  const lucky = buildLuckyCatVolume(true);
  const stampLo = projectVoxelVolume(lucky, -0.35, 0.56, 'dark', -0.46, -0.54, 0.72, 0, 1);
  const stampHi = projectVoxelVolume(lucky, -0.35, 0.56, 'dark', -0.46, -0.54, 0.72, 0, 2);
  const pxLo = stampLo.color.reduce((n, c) => n + (c !== 0 ? 1 : 0), 0);
  const pxHi = stampHi.color.reduce((n, c) => n + (c !== 0 ? 1 : 0), 0);
  assert.equal(stampHi.renderScale, 2);
  assert.ok(pxHi > pxLo * 3.2, `Expected ~4x 1080p pixel density: lo=${pxLo}, hi=${pxHi}`);
  assert.ok(stampHi.maxShadowH > 30, `Expected maxShadowH tracked on stamp, got ${stampHi.maxShadowH}`);

  // 3. Verify Dirty-Rect restore + applyDepthOutlineAndCreaseInRect matches full-frame post-pass BIT-FOR-BIT!
  const W = 220;
  const H = 220;
  const bg = hexToAbgr('#080a10');
  const floorCol = hexToAbgr('#4a3b34');
  const outline = hexToAbgr('#120d1d');

  const staticFb = new VoxelFrameBuffer(W, H);
  staticFb.clear(bg);
  for (let y = 70; y < 190; y += 1) {
    for (let x = 30; x < 190; x += 1) {
      const i = y * W + x;
      staticFb.color[i] = floorCol;
      staticFb.depth[i] = -60;
      staticFb.entityId[i] = 0;
    }
  }

  // Reference full-frame render
  const refFb = new VoxelFrameBuffer(W, H);
  refFb.copyFrom(staticFb);
  refFb.blitStamp(stampHi, 110, 140, 10, 12);
  refFb.applyDepthOutlineAndCrease(outline, 11.5, -1, -1);

  // Dirty-rect render (pre-baked static + copyRectFrom + blit + applyDepthOutlineAndCreaseInRect)
  const dirtyFb = new VoxelFrameBuffer(W, H);
  dirtyFb.copyFrom(staticFb);
  dirtyFb.applyDepthOutlineAndCrease(outline, 11.5, -1, -1);

  const rect = {
    minX: Math.max(1, 110 - stampHi.anchorX - 2),
    maxX: Math.min(W - 2, 110 - stampHi.anchorX + stampHi.w + 2),
    minY: Math.max(1, 140 - stampHi.anchorY - 2),
    maxY: Math.min(H - 2, 140 - stampHi.anchorY + stampHi.h + 2),
  };
  dirtyFb.copyRectFrom(staticFb, rect);
  dirtyFb.blitStamp(stampHi, 110, 140, 10, 12);
  dirtyFb.applyDepthOutlineAndCreaseInRect(outline, 11.5, -1, -1, 0xff76cff5, 0xfff8bd38, rect);

  let mismatches = 0;
  for (let i = 0; i < refFb.color.length; i += 1) {
    if (refFb.color[i] !== dirtyFb.color[i]) mismatches += 1;
  }
  assert.equal(mismatches, 0, `Dirty-rect 1080p render must be bit-for-bit identical to full-frame render (mismatches=${mismatches})`);
});

test('Silicon Valley Studio Gym (treadmill, barbell rack, dumbbells) and Half-Court Basketball models project at 1080p', () => {
  const countPx = (s) => s.color.reduce((n, c) => n + (c !== 0 ? 1 : 0), 0);
  const treadmill = projectVoxelVolume(buildTreadmillVolume(true, 1), 0.12, 0.56, 'dark', -0.46, -0.54, 0.72, 0, 2);
  const barbell = projectVoxelVolume(buildBarbellRackVolume(true, 0), 0.44, 0.56, 'dark', -0.46, -0.54, 0.72, 0, 2);
  const dumbbells = projectVoxelVolume(buildDumbbellRackVolume(), 0.64, 0.56, 'light', -0.46, -0.54, 0.72, 0, 2);
  const hoop = projectVoxelVolume(buildBasketballHoopVolume(true), 0.44 + Math.PI / 2, 0.56, 'light', -0.46, -0.54, 0.72, Math.PI / 2, 2);
  const ball = projectVoxelVolume(buildBasketballVolume(), 0.44, 0.56, 'dark', -0.46, -0.54, 0.72, 0, 2);

  assert.ok(countPx(treadmill) > 900, `Expected high-detail 1080p treadmill, got ${countPx(treadmill)}`);
  assert.ok(countPx(barbell) > 900, `Expected high-detail 1080p Olympic barbell rack, got ${countPx(barbell)}`);
  assert.ok(countPx(dumbbells) > 350, `Expected 1080p dumbbell rack, got ${countPx(dumbbells)}`);
  assert.ok(countPx(hoop) > 1200, `Expected high-detail 1080p glass basketball hoop, got ${countPx(hoop)}`);
  assert.ok(countPx(ball) > 120, `Expected 1080p 3D basketball, got ${countPx(ball)}`);
});
