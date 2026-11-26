/**
 * Silicon Valley AI Agent Studio — True 1080p Pure-CPU Adaptive Miniature 3D Figurine Engine.
 *
 * 100% CPU-First (Zero GPU / Zero WebGL / Zero Third-Party 3D Libraries):
 *   - Dual-Resolution Adaptive Pipeline:
 *       • Settled Mode: True 1080p (`1920×1080`, `rs = 2`) Miniature 3D Figurine Renderer
 *         with 26-neighbor smoothed 3×3×3 normals, 12-band Oklab gradients, Blinn-Phong ceramic/metal sheen,
 *         Static Scene Pre-Bake (`staticFbHi`), and Disjoint Dirty-Rect Partial Updates (~3-4ms Pure CPU!)
 *       • Active 360° Orbit Mode: Instant 540p (`960×540`, `rs = 1`) for locked 60 FPS rotation
 *   - Silicon Valley Tech Loft Architecture & Zoning:
 *       • Core Engineering Bay (Motorized Standing Studio Desks, Nordic Rug, Code Repo Credenzas)
 *       • Liquid-Cooled Compute/CI Pod, Holographic API Cloud Hub, Satellite Web Uplink, Glass Launch Pod
 *       • Glass Biometric Security Turnstile, Apple-Aluminum Context Compressor, Blinking Server Rack
 *       • Southwest Mini Gym Zone (Rubber Mat + Smart Treadmill + Olympic Barbell Power Rack + Dumbbell Rack)
 *       • Southeast Indoor Half-Court Basketball (Golden Maple Court + White 3-Pt Arc + Blue Painted Key
 *         + Tempered-Glass Hoop + Interactive 3D Parabolic Basketball Shooting Physics!)
 *       • Studio Mascots: Ceramic Lucky Cat (`.vox`), Perforated Monstera (`.vox`), Office Ginger Cat,
 *         La Marzocco Pour-Over Coffee Bar, and live drag-and-drop custom `.vox` showcase support!
 */
import type { FoundryAudio } from '../audio.ts';
import type {
  AmbientInteractionKind,
  FactorySnapshot,
  InspectorSelection,
  LiveStreamPulse,
} from '../../shared/types.ts';
import { getPixelGuildPalette, ROLE_COSTUMES, type PixelGuildPalette } from '../pixel/palette.ts';
import {
  computePixelRoomLayout,
  homePointForBot,
  resolvePixelStationPoint,
  updateActorBehavior,
  type FloorPaperBall,
  type FlyingPigeon,
  type PixelActor,
  type PixelRoomLayout,
} from '../pixel/world.ts';
import {
  buildBarbellRackVolume,
  buildBasketballHoopVolume,
  buildBasketballVolume,
  buildBookshelfVolume,
  buildCharacterVolume,
  buildCoffeeBarVolume,
  buildCompactorVolume,
  buildCortexDeskVolume,
  buildDeliveryChestVolume,
  buildDumbbellRackVolume,
  buildGuildCatVolume,
  buildLuckyCatVolume,
  buildMcpPortalVolume,
  buildMonsteraVolume,
  buildPropVolume,
  buildSecurityGateVolume,
  buildServerRackVolume,
  buildShellForgeVolume,
  buildSubDeskVolume,
  buildTreadmillVolume,
  buildWebPerchVolume,
  VoxelStampCache,
} from './models.ts';
import { addLightTintAbgr, darkenAbgr, hexToAbgr, hexToRgb } from './oklab.ts';
import {
  VoxelFrameBuffer,
  type PixelBounds,
  type VoxelSpriteStamp,
  type VoxelVolume,
} from './rasterizer.ts';
import { parseVoxBytes } from './vox.ts';

interface PixelParticle3D {
  wx: number;
  wy: number;
  wz: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'pixel' | 'heart' | 'zzz' | 'steam';
}

interface FloatingTag3D {
  wx: number;
  wy: number;
  wz: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface FlyingPacket3D {
  id: string;
  kind: 'team' | 'summary' | 'handoff';
  fromWx: number;
  fromWy: number;
  toWx: number;
  toWy: number;
  progress: number;
}

interface BasketballShot3D {
  fromWx: number;
  fromWy: number;
  progress: number;
  swished: boolean;
}

interface EntityRecord {
  selection?: InspectorSelection;
  ambient?:
    | { kind: 'coffee'; wx: number; wy: number }
    | { kind: 'cat'; wx: number; wy: number }
    | { kind: 'lucky_cat'; wx: number; wy: number }
    | { kind: 'monstera'; idx: number; wx: number; wy: number }
    | { kind: 'custom_vox'; wx: number; wy: number }
    | { kind: 'treadmill'; wx: number; wy: number }
    | { kind: 'barbell'; wx: number; wy: number }
    | { kind: 'basketball'; wx: number; wy: number }
    | { kind: 'lamp' };
}

interface PointLight3D {
  wx: number;
  wy: number;
  r: number;
  g: number;
  b: number;
  radius: number;
  intensity: number;
}

interface DynamicRenderItem {
  stamp: VoxelSpriteStamp;
  wx: number;
  wy: number;
  wz: number;
  vx: number;
  vy: number;
  depth: number;
  objYaw: number;
  entityId: number;
  castShadow: boolean;
  bounds: PixelBounds;
}

const V_WIDTH_LO = 960;
const V_HEIGHT_LO = 540;
const V_WIDTH_HI = 1920;
const V_HEIGHT_HI = 1080;

// Unified base studio diorama dimensions (in rs=1 voxel units; 2× automatically at True 1080p!)
const FLOOR_HALF_W = 280;
const FLOOR_HALF_D = 176;
const WALL_H = 64;
const PLINTH_DEPTH = 18;
const CAMERA_SETTLE_SEC = 0.12;

const SHADOW_DIR_X = 0.46;
const SHADOW_DIR_Y = 0.54;

// Architectural floor zone bounds (in base world coords)
const GYM_MIN_X = -266;
const GYM_MAX_X = -108;
const GYM_MIN_Y = 48;
const GYM_MAX_Y = 166;

const COURT_MIN_X = 78;
const COURT_MAX_X = 266;
const COURT_MIN_Y = 36;
const COURT_MAX_Y = 166;
const HOOP_BASE_WX = 256;
const HOOP_RIM_WX = 244;
const HOOP_RIM_WY = 101;

const LUCKY_FORTUNES = [
  '上线零 Bug ✦',
  '融资翻倍 ✦',
  '灵感爆棚 ✦',
  '基准全绿 ✦',
  '好运加满 ✦',
];

const HOOP_CHEERS = [
  '三分空心入网 Swish! 🏀',
  '压哨绝杀三分! 🏀',
  '丝滑干拔跳投 ✦',
  '库里附体 3PT! 🏀',
];

const SECTOR_CN_NAMES: Record<string, string> = {
  'src/auth': '认证代码库',
  'src/session': '会话代码库',
  'src/crypto': '加密代码库',
  'src/host': '宿主代码库',
  'src/client': '前端代码库',
  'src/shared': '核心代码库',
  'src/engine': '引擎代码库',
  'src/ui': '界面代码库',
  'tests/auth': '测试套件库',
  tests: '测试套件库',
  'src/api': '接口代码库',
  scripts: '构建脚本库',
  workspace: '项目代码库',
};

function friendlySectorLabel(key: string, fallback: string): string {
  if (SECTOR_CN_NAMES[key]) return SECTOR_CN_NAMES[key];
  const clean = fallback.replace(/\/$/, '');
  return clean.length > 11 ? clean.slice(0, 10) + '…' : clean;
}

function basenameOf(pathStr?: string): string | undefined {
  if (!pathStr) return undefined;
  return pathStr.replace(/\\/g, '/').split('/').pop() || pathStr;
}

function unionBounds(a: PixelBounds, b: PixelBounds): PixelBounds {
  return {
    minX: Math.min(a.minX, b.minX),
    maxX: Math.max(a.maxX, b.maxX),
    minY: Math.min(a.minY, b.minY),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

function mergeDirtyRects(rects: readonly PixelBounds[], gap = 4): PixelBounds[] {
  if (rects.length <= 1) return rects.slice();
  const list: { minX: number; maxX: number; minY: number; maxY: number }[] = rects.map((r) => ({ ...r }));
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < list.length; i += 1) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j += 1) {
        const b = list[j];
        if (
          a.minX <= b.maxX + gap &&
          a.maxX + gap >= b.minX &&
          a.minY <= b.maxY + gap &&
          a.maxY + gap >= b.minY
        ) {
          a.minX = Math.min(a.minX, b.minX);
          a.maxX = Math.max(a.maxX, b.maxX);
          a.minY = Math.min(a.minY, b.minY);
          a.maxY = Math.max(a.maxY, b.maxY);
          list.splice(j, 1);
          merged = true;
          break;
        }
      }
      if (merged) break;
    }
  }
  return list;
}

export interface VoxelGuildEngineOptions {
  theme: 'dark' | 'light';
  audio?: FoundryAudio;
  onSelect?: (selection: InspectorSelection | null) => void;
  onAmbientInteract?: (kind: AmbientInteractionKind) => void;
  onQualityModeChange?: (mode: '1080p' | '540p') => void;
}

export class VoxelGuildEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  // Dual-resolution virtual buffers: 960×540 (orbit) & True 1920×1080 (settled figurine mode)
  private readonly vCanvasLo: HTMLCanvasElement;
  private readonly vCtxLo: CanvasRenderingContext2D;
  private readonly fbLo = new VoxelFrameBuffer(V_WIDTH_LO, V_HEIGHT_LO);
  private readonly staticFbLo = new VoxelFrameBuffer(V_WIDTH_LO, V_HEIGHT_LO);
  private staticArchKeyLo = '';
  private staticBoundsLo: PixelBounds = { minX: 1, maxX: V_WIDTH_LO - 2, minY: 1, maxY: V_HEIGHT_LO - 2 };

  private readonly vCanvasHi: HTMLCanvasElement;
  private readonly vCtxHi: CanvasRenderingContext2D;
  private readonly fbHi = new VoxelFrameBuffer(V_WIDTH_HI, V_HEIGHT_HI);
  private readonly staticFbHi = new VoxelFrameBuffer(V_WIDTH_HI, V_HEIGHT_HI);
  private staticSceneKeyHi = '';
  private staticBoundsHi: PixelBounds = { minX: 1, maxX: V_WIDTH_HI - 2, minY: 1, maxY: V_HEIGHT_HI - 2 };
  private staticEntitiesHi: EntityRecord[] = [];
  private readonly staticEntityRectsHi = new Map<number, PixelBounds>();
  private prevDirtyRectsHi: PixelBounds[] = [];
  private prevHoveredEntityIdHi = -1;
  private prevSelectedEntityIdHi = -1;

  private activeResScale: 1 | 2 = 2;
  private cameraQuietSec = CAMERA_SETTLE_SEC;

  private readonly stamps = new VoxelStampCache();
  private readonly audio?: FoundryAudio;
  private readonly onSelect?: (selection: InspectorSelection | null) => void;
  private readonly onAmbientInteract?: (kind: AmbientInteractionKind) => void;
  private readonly onQualityModeChange?: (mode: '1080p' | '540p') => void;

  private theme: 'dark' | 'light';
  private palette: PixelGuildPalette;

  private snapshot: FactorySnapshot | null = null;
  private layout: PixelRoomLayout | null = null;
  private livePulse: LiveStreamPulse | null = null;
  private selection: InspectorSelection | null = null;

  private readonly actors = new Map<string, PixelActor>();
  private readonly paperBalls: FloorPaperBall[] = [];
  private readonly pigeons: FlyingPigeon[] = [];
  private readonly particles: PixelParticle3D[] = [];
  private readonly tags: FloatingTag3D[] = [];
  private readonly flyingPackets: FlyingPacket3D[] = [];
  private readonly seenPacketIds = new Set<string>();
  private readonly seenFlightIds = new Set<string>();

  private customVox: { name: string; vol: VoxelVolume; rev: number; spinTimer: number } | null = null;

  private entities: EntityRecord[] = [];
  private hoveredEntityId = -1;

  private stampBanner: { allowed: boolean; life: number; maxLife: number } | null = null;
  private questClearBanner: { text: string; life: number; maxLife: number } | null = null;
  private doorOpenTimer = 0;
  private coffeeBrewTimer = 0;
  private catHappyTimer = 0;
  private luckyCatWaveTimer = 0;
  private luckyFortuneIdx = 0;
  private hoopCheerIdx = 0;
  private treadmillRunTimer = 0;
  private barbellPumpTimer = 0;
  private hoopSwishTimer = 0;
  private basketballShot: BasketballShot3D | null = null;
  private idleShootCooldown = 1.5;
  private monsteraWiggleTimers: number[] = [0, 0, 0, 0];
  private shakeTrauma = 0;

  private width = 0;
  private height = 0;
  private dpr = 1;

  // 360° Diorama Orbit Camera (`camZoom` is in logical 960×540 units so 540p <-> 1080p switches seamlessly!)
  private camYaw = 0.44;
  private targetCamYaw = 0.44;
  private camPitch = 0.56;
  private targetCamPitch = 0.56;
  private panX = 0;
  private panY = 0;
  private targetPanX = 0;
  private targetPanY = 0;
  private camZoom = 1.44;
  private targetCamZoom = 1.44;
  private userZoomed = false;

  private dragMode: 'none' | 'pan' | 'orbit' = 'none';
  private dragMoved = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragOriginX = 0;
  private dragOriginY = 0;
  private dragOriginYaw = 0;
  private dragOriginPitch = 0;

  private rafId = 0;
  private lastFrameMs = 0;
  private elapsedSec = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement, options: VoxelGuildEngineOptions) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas context unavailable');
    this.ctx = ctx;

    this.vCanvasLo = document.createElement('canvas');
    this.vCanvasLo.width = V_WIDTH_LO;
    this.vCanvasLo.height = V_HEIGHT_LO;
    const vCtxLo = this.vCanvasLo.getContext('2d');
    if (!vCtxLo) throw new Error('Virtual 540p canvas unavailable');
    this.vCtxLo = vCtxLo;

    this.vCanvasHi = document.createElement('canvas');
    this.vCanvasHi.width = V_WIDTH_HI;
    this.vCanvasHi.height = V_HEIGHT_HI;
    const vCtxHi = this.vCanvasHi.getContext('2d');
    if (!vCtxHi) throw new Error('Virtual 1080p canvas unavailable');
    this.vCtxHi = vCtxHi;

    this.theme = options.theme;
    this.audio = options.audio;
    this.onSelect = options.onSelect;
    this.onAmbientInteract = options.onAmbientInteract;
    this.onQualityModeChange = options.onQualityModeChange;
    this.palette = getPixelGuildPalette(this.theme);

    this.bindEvents();
    this.measure();
    this.fitToBounds(true);
    this.onQualityModeChange?.('1080p');
    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  setTheme(theme: 'dark' | 'light'): void {
    this.theme = theme;
    this.palette = getPixelGuildPalette(theme);
    this.staticArchKeyLo = '';
    this.staticSceneKeyHi = '';
  }

  setSelection(selection: InspectorSelection | null): void {
    this.selection = selection;
  }

  setLivePulse(pulse: LiveStreamPulse | null): void {
    this.livePulse = pulse;
  }

  loadCustomVoxFile(fileName: string, bytes: Uint8Array): { ok: boolean; error?: string } {
    try {
      const vol = parseVoxBytes(bytes, { defaultKind: 'ceramic' });
      const rev = (this.customVox?.rev ?? 0) + 1;
      this.stamps.clearCustomKeyPrefix('customvox:');
      const cleanName = fileName.replace(/\.vox$/i, '').slice(0, 18);
      this.customVox = { name: cleanName, vol, rev, spinTimer: 2.5 };
      this.audio?.playTurnComplete();
      this.spawnBurst3D(-10, 46, 26, this.palette.gold, 14);
      this.addTag3D(-10, 46, 48, `已载入 ${cleanName}.vox ✦`, this.palette.gold);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : '无效的 .vox 文件' };
    }
  }

  orbitBy(deltaYaw: number): void {
    this.targetCamYaw += deltaYaw;
  }

  cyclePitch(): void {
    if (this.targetCamPitch < 0.52) this.targetCamPitch = 0.56;
    else if (this.targetCamPitch < 0.74) this.targetCamPitch = 0.82;
    else this.targetCamPitch = 0.46;
  }

  resetCamera(): void {
    this.targetCamYaw = 0.44;
    this.targetCamPitch = 0.56;
    this.targetPanX = 0;
    this.targetPanY = 0;
    this.userZoomed = false;
    this.fitToBounds(false);
  }

  fitToBounds(immediate = false): void {
    if (this.width <= 0 || this.height <= 0) return;
    const zx = (this.width * 1.08) / V_WIDTH_LO;
    const zy = (this.height * 1.08) / V_HEIGHT_LO;
    let zoom = Math.max(0.85, Math.min(3.2, Math.min(zx, zy)));
    const native1080Zoom = 2 / this.dpr;
    if (Math.abs(zoom - native1080Zoom) < 0.14) zoom = native1080Zoom;
    this.targetCamZoom = zoom;
    if (immediate) {
      this.camZoom = zoom;
      this.panX = this.targetPanX;
      this.panY = this.targetPanY;
    }
  }

  private layoutToWorld(lx: number, ly: number): { wx: number; wy: number } {
    const wh = this.layout?.wallHeight ?? 62;
    const lw = this.layout?.width ?? 640;
    const lh = this.layout?.height ?? 408;
    const nx = (lx / lw - 0.5) * 2;
    const ny = ((ly - wh) / Math.max(1, lh - wh) - 0.5) * 2;
    return {
      wx: nx * (FLOOR_HALF_W - 26),
      wy: ny * (FLOOR_HALF_D - 22),
    };
  }

  private worldToVirtual(
    wx: number,
    wy: number,
    wz: number,
    rs: 1 | 2 = this.activeResScale,
  ): { vx: number; vy: number; depth: number } {
    const cosY = Math.cos(this.camYaw);
    const sinY = Math.sin(this.camYaw);
    const sinP = Math.sin(this.camPitch);
    const cosP = Math.cos(this.camPitch);
    const rx = wx * cosY - wy * sinY;
    const ry = wx * sinY + wy * cosY;
    const w = rs === 2 ? V_WIDTH_HI : V_WIDTH_LO;
    const h = rs === 2 ? V_HEIGHT_HI : V_HEIGHT_LO;
    return {
      vx: w * 0.5 + rx * rs,
      vy: h * 0.54 + (ry * sinP - wz * cosP) * rs,
      depth: (ry * cosP + wz * sinP) * rs,
    };
  }

  private virtualToScreen(vx: number, vy: number, rs: 1 | 2 = this.activeResScale): { x: number; y: number } {
    return {
      x: (vx / rs - V_WIDTH_LO * 0.5) * this.camZoom + this.width * 0.5 + this.panX,
      y: (vy / rs - V_HEIGHT_LO * 0.5) * this.camZoom + this.height * 0.5 + this.panY,
    };
  }

  private screenToVirtual(clientX: number, clientY: number, rs: 1 | 2 = this.activeResScale): { vx: number; vy: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      vx: ((sx - this.width * 0.5 - this.panX) / this.camZoom + V_WIDTH_LO * 0.5) * rs,
      vy: ((sy - this.height * 0.5 - this.panY) / this.camZoom + V_HEIGHT_LO * 0.5) * rs,
    };
  }

  private computeItemBounds(
    stamp: VoxelSpriteStamp,
    wx: number,
    wy: number,
    wz: number,
    projVx: number,
    projVy: number,
    castShadow: boolean,
    rs: 1 | 2,
  ): PixelBounds | null {
    const fw = rs === 2 ? V_WIDTH_HI : V_WIDTH_LO;
    const fh = rs === 2 ? V_HEIGHT_HI : V_HEIGHT_LO;
    const startX = Math.round(projVx) - stamp.anchorX;
    const startY = Math.round(projVy) - stamp.anchorY;
    let minX = startX;
    let maxX = startX + stamp.w - 1;
    let minY = startY;
    let maxY = startY + stamp.h - 1;

    if (castShadow && wz <= 2 && stamp.maxShadowH > 0) {
      const r = Math.hypot(stamp.shadowMaskW, stamp.shadowMaskH) + 2;
      const maxDist = stamp.maxShadowH * 0.48;
      const dotRad = rs >= 2 ? 2 : 1;
      const sxOff = SHADOW_DIR_X * maxDist;
      const syOff = SHADOW_DIR_Y * maxDist;
      const pts: [number, number][] = [
        [wx - r, wy - r],
        [wx + r, wy - r],
        [wx + r, wy + r],
        [wx - r, wy + r],
        [wx - r + sxOff, wy - r + syOff],
        [wx + r + sxOff, wy - r + syOff],
        [wx + r + sxOff, wy + r + syOff],
        [wx - r + sxOff, wy + r + syOff],
      ];
      for (let i = 0; i < pts.length; i += 1) {
        const p = this.worldToVirtual(pts[i][0], pts[i][1], 0, rs);
        const px = Math.round(p.vx);
        const py = Math.round(p.vy);
        if (px - 1 < minX) minX = px - 1;
        if (px + dotRad + 1 > maxX) maxX = px + dotRad + 1;
        if (py - 1 < minY) minY = py - 1;
        if (py + dotRad + 1 > maxY) maxY = py + dotRad + 1;
      }
    }

    minX = Math.max(1, minX - 2);
    maxX = Math.min(fw - 2, maxX + 2);
    minY = Math.max(1, minY - 2);
    maxY = Math.min(fh - 2, maxY + 2);
    if (minX > maxX || minY > maxY) return null;
    return { minX, maxX, minY, maxY };
  }

  setSnapshot(next: FactorySnapshot): void {
    const prev = this.snapshot;
    const sessionSwitched = Boolean(prev && prev.sessionId !== next.sessionId);
    this.snapshot = next;
    const nextLayout = computePixelRoomLayout(next);
    this.layout = nextLayout;

    if (sessionSwitched) {
      this.actors.clear();
      this.seenFlightIds.clear();
      this.seenPacketIds.clear();
      this.flyingPackets.length = 0;
      this.pigeons.length = 0;
      this.paperBalls.length = 0;
      this.tags.length = 0;
      this.staticArchKeyLo = '';
      this.staticSceneKeyHi = '';
    }

    const botIds = new Set(next.bots.map((b) => b.id));
    for (const id of this.actors.keys()) {
      if (!botIds.has(id)) this.actors.delete(id);
    }

    const pickRoleIndex = (bot: FactorySnapshot['bots'][number], idx: number): number => {
      if (bot.isMain) return 0;
      const r = `${bot.role} ${bot.label}`.toLowerCase();
      if (r.includes('锻造') || r.includes('infra') || r.includes('ci') || r.includes('test') || r.includes('build')) return 3;
      if (r.includes('侦察') || r.includes('探索') || r.includes('安全') || r.includes('scout') || r.includes('sec')) return 2;
      if (r.includes('法师') || r.includes('架构') || r.includes('arch') || r.includes('sys')) return 1;
      if (r.includes('学者') || r.includes('文档') || r.includes('研究') || r.includes('doc') || r.includes('review')) return 4;
      return ((idx - 1) % (ROLE_COSTUMES.length - 1)) + 1;
    };

    next.bots.forEach((bot, idx) => {
      const existing = this.actors.get(bot.id);
      if (!existing) {
        const home = homePointForBot(nextLayout, bot);
        const roleIndex = pickRoleIndex(bot, idx);
        const spawnAtDoor = Boolean(prev && !sessionSwitched && !bot.isMain && !bot.exited);
        const startX = spawnAtDoor ? nextLayout.guildDoor.entryX : home.x;
        const startY = spawnAtDoor ? nextLayout.guildDoor.entryY : home.y;

        this.actors.set(bot.id, {
          id: bot.id,
          label: bot.label,
          roleIndex,
          isMain: bot.isMain,
          x: startX,
          y: startY,
          targetX: home.x,
          targetY: home.y,
          facingLeft: idx % 2 === 1,
          yaw: 0,
          pose: spawnAtDoor ? 'walk' : 'idle',
          animTime: idx * 0.4,
          speechText: spawnAtDoor ? '加入 Sprint!' : undefined,
          speechTimer: spawnAtDoor ? 2.0 : 0,
          idleActivity: 'desk',
          idleTimer: 2.5 + Math.random() * 2.5,
          idleGoalX: home.x,
          idleGoalY: home.y,
          caffeineTimer: 0,
          exitStage: bot.exited ? 'gone' : undefined,
        });

        if (spawnAtDoor) {
          this.doorOpenTimer = Math.max(this.doorOpenTimer, 2.4);
          this.audio?.playSubagentSpawn();
          const wpos = this.layoutToWorld(startX, startY);
          this.spawnBurst3D(wpos.wx, wpos.wy, 22, this.palette.cyan, 10);
          this.addTag3D(wpos.wx, wpos.wy, 50, `${bot.label} 入驻`, this.palette.cyan);
        }
      } else {
        existing.label = bot.label;
      }
    });

    this.reconcilePaperBalls(nextLayout, next.compaction.contextPressure, next.compaction.active);

    if (!prev || sessionSwitched) {
      for (const p of next.packets) this.seenPacketIds.add(p.id);
      for (const f of next.activeFlights) this.seenFlightIds.add(f.callId);
      return;
    }

    if (!prev.isRunning && next.isRunning) {
      const mainActor = this.actors.get('main');
      if (mainActor) {
        mainActor.speechText = '收到新需求!';
        mainActor.speechTimer = 1.8;
        const wpos = this.layoutToWorld(mainActor.x, mainActor.y);
        this.spawnBurst3D(wpos.wx, wpos.wy, 40, this.palette.gold, 8);
      }
      this.luckyCatWaveTimer = Math.max(this.luckyCatWaveTimer, 2.2);
    }

    for (const f of next.activeFlights) {
      if (!this.seenFlightIds.has(f.callId)) {
        this.seenFlightIds.add(f.callId);
        this.audio?.playToolCall(this.seenFlightIds.size);
        const dest = resolvePixelStationPoint(nextLayout, f);
        if (f.category === 'web') {
          this.pigeons.push({ id: f.callId, x: dest.stationX, y: dest.stationY, progress: 0, returning: false });
        }
      }
    }

    const nextActiveSet = new Set(next.activeFlights.map((f) => f.callId));
    for (const oldF of prev.activeFlights) {
      if (!nextActiveSet.has(oldF.callId)) {
        const done = next.recentFlights.find((r) => r.callId === oldF.callId);
        const ok = done?.ok !== false;
        const dest = resolvePixelStationPoint(nextLayout, oldF);
        const wp = this.layoutToWorld(dest.stationX, dest.stationY);
        this.audio?.playToolResult(ok);
        if (ok) {
          this.spawnBurst3D(wp.wx, wp.wy, 28, this.palette.green, 8);
          const shortName = basenameOf(oldF.filePath) ?? oldF.toolName.slice(0, 12);
          this.addTag3D(wp.wx, wp.wy, 52, `✓ ${shortName}`, this.palette.green);
        } else {
          this.spawnBurst3D(wp.wx, wp.wy, 28, this.palette.red, 10);
          this.addTag3D(wp.wx, wp.wy, 52, `✕ ${oldF.toolName.slice(0, 10)}`, this.palette.red);
        }
      }
    }

    if (!prev.approvalGate.pending && next.approvalGate.pending) {
      this.audio?.playApprovalAlert();
      this.shakeTrauma = Math.max(this.shakeTrauma, 0.35);
      const gp = this.layoutToWorld(
        nextLayout.securityGate.x + nextLayout.securityGate.w / 2,
        nextLayout.securityGate.y + nextLayout.securityGate.h / 2,
      );
      this.addTag3D(gp.wx, gp.wy, 52, '等待对话审批', this.palette.red);
    } else if (prev.approvalGate.pending && !next.approvalGate.pending && next.approvalGate.decidedOutcome) {
      const allowed = next.approvalGate.decidedOutcome === 'allowed-once';
      this.audio?.playStamp(allowed);
      this.shakeTrauma = Math.max(this.shakeTrauma, 0.5);
      this.stampBanner = { allowed, life: 1.65, maxLife: 1.65 };
      const gp = this.layoutToWorld(
        nextLayout.securityGate.x + nextLayout.securityGate.w / 2,
        nextLayout.securityGate.y + nextLayout.securityGate.h / 2,
      );
      this.spawnBurst3D(gp.wx, gp.wy, 30, allowed ? this.palette.green : this.palette.red, 14);
    }

    if (
      (!prev.compaction.active && next.compaction.active) ||
      next.compaction.compactionCount > prev.compaction.compactionCount
    ) {
      this.audio?.playCompaction();
      this.shakeTrauma = Math.max(this.shakeTrauma, 0.45);
      for (const b of this.paperBalls) b.sucking = true;
      const cp = this.layoutToWorld(
        nextLayout.compactorPress.x + nextLayout.compactorPress.w / 2,
        nextLayout.compactorPress.y + nextLayout.compactorPress.h / 2,
      );
      this.addTag3D(cp.wx, cp.wy, 52, '记忆压缩中', this.palette.purple);
    }

    if (
      next.kpis.deliverables > prev.kpis.deliverables ||
      (prev.lastEventType !== 'turn/end' && next.lastEventType === 'turn/end' && next.kpis.errors === prev.kpis.errors)
    ) {
      this.audio?.playTurnComplete();
      this.questClearBanner = { text: '★ 本轮迭代已上线 ★', life: 2.3, maxLife: 2.3 };
      this.luckyCatWaveTimer = 3.2;
      this.spawnBurst3D(0, 0, 44, this.palette.gold, 20);
    }

    for (const pkt of next.packets) {
      if (!this.seenPacketIds.has(pkt.id)) {
        this.seenPacketIds.add(pkt.id);
        const fa = this.actors.get(pkt.fromId);
        const ta = this.actors.get(pkt.toId);
        const fPos = fa ? this.layoutToWorld(fa.x, fa.y) : { wx: 0, wy: 0 };
        const tPos = ta ? this.layoutToWorld(ta.x, ta.y) : { wx: 0, wy: 0 };
        if (ta) {
          ta.speechText = pkt.kind === 'handoff' ? '收到成果同步' : '收到团队消息';
          ta.speechTimer = 1.8;
        }
        this.flyingPackets.push({
          id: pkt.id,
          kind: pkt.kind,
          fromWx: fPos.wx,
          fromWy: fPos.wy,
          toWx: tPos.wx,
          toWy: tPos.wy,
          progress: 0,
        });
      }
    }
  }

  private triggerAmbientCoffee(wx: number, wy: number): void {
    this.audio?.playCoffeeBoost();
    this.coffeeBrewTimer = 2.6;
    this.addTag3D(wx, wy, 44, '硅谷手冲瑰夏 ☕', this.palette.gold);
    for (let i = 0; i < 6; i += 1) {
      this.particles.push({
        wx: wx + (Math.random() - 0.5) * 10,
        wy: wy + (Math.random() - 0.5) * 10,
        wz: 30,
        vx: (Math.random() - 0.5) * 8,
        vy: (Math.random() - 0.5) * 8,
        vz: 18 + Math.random() * 14,
        life: 0.9 + Math.random() * 0.4,
        maxLife: 1.3,
        size: 3,
        color: this.palette.white,
        kind: 'steam',
      });
    }
    for (const actor of this.actors.values()) {
      if (actor.exitStage !== 'gone') actor.caffeineTimer = 4.0;
    }
    this.onAmbientInteract?.('brew_coffee');
  }

  private triggerAmbientPetCat(wx: number, wy: number): void {
    this.catHappyTimer = 2.6;
    this.audio?.playCatPurr();
    this.addTag3D(wx, wy, 30, '喵呜~ ♪', this.palette.pink);
    for (let i = 0; i < 4; i += 1) {
      this.particles.push({
        wx: wx + (Math.random() - 0.5) * 12,
        wy: wy + (Math.random() - 0.5) * 12,
        wz: 22,
        vx: (Math.random() - 0.5) * 12,
        vy: (Math.random() - 0.5) * 12,
        vz: 18 + Math.random() * 10,
        life: 1.0,
        maxLife: 1.0,
        size: 3,
        color: this.palette.pink,
        kind: 'heart',
      });
    }
    this.onAmbientInteract?.('pet_cat');
  }

  private triggerAmbientLuckyCat(wx: number, wy: number): void {
    this.luckyCatWaveTimer = 3.0;
    this.audio?.playTurnComplete();
    const fortune = LUCKY_FORTUNES[this.luckyFortuneIdx % LUCKY_FORTUNES.length];
    this.luckyFortuneIdx += 1;
    this.addTag3D(wx, wy, 50, fortune, this.palette.gold);
    this.spawnBurst3D(wx, wy, 36, this.palette.gold, 14);
    this.onAmbientInteract?.('pet_cat');
  }

  private triggerAmbientMonstera(idx: number, wx: number, wy: number): void {
    this.monsteraWiggleTimers[idx] = 2.0;
    this.audio?.playTypingTick();
    this.addTag3D(wx, wy, 50, '龟背竹轻颤 🌿', this.palette.green);
    this.spawnBurst3D(wx, wy, 32, this.palette.green, 8);
  }

  private triggerAmbientTreadmill(wx: number, wy: number): void {
    this.treadmillRunTimer = 4.2;
    this.audio?.playCoffeeBoost();
    this.addTag3D(wx, wy, 48, '配速 4\'30" · 状态拉满 🏃', this.palette.cyan);
    this.spawnBurst3D(wx, wy, 28, this.palette.cyan, 10);
    this.onAmbientInteract?.('use_treadmill');
  }

  private triggerAmbientBarbell(wx: number, wy: number): void {
    this.barbellPumpTimer = 3.6;
    this.audio?.playStamp(true);
    this.addTag3D(wx, wy, 52, '卧推 PR +5kg 💪', this.palette.orange);
    this.spawnBurst3D(wx, wy, 32, this.palette.gold, 12);
    this.onAmbientInteract?.('lift_weights');
  }

  private triggerBasketballShot(fromWx = 152, fromWy = 102): void {
    if (this.basketballShot && this.basketballShot.progress < 0.72) return;
    this.basketballShot = {
      fromWx: Math.max(COURT_MIN_X + 18, Math.min(205, fromWx + (Math.random() - 0.5) * 18)),
      fromWy: Math.max(COURT_MIN_Y + 20, Math.min(COURT_MAX_Y - 20, fromWy + (Math.random() - 0.5) * 26)),
      progress: 0,
      swished: false,
    };
    this.audio?.playTypingTick();
    this.onAmbientInteract?.('shoot_hoops');
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.unbindEvents();
  }

  private reconcilePaperBalls(layout: PixelRoomLayout, pressure: number, compacting: boolean): void {
    const desired = compacting ? Math.max(8, this.paperBalls.length) : Math.floor(Math.max(0, pressure - 0.2) * 14);
    while (this.paperBalls.length < desired && this.paperBalls.length < 14) {
      const id = this.paperBalls.length + 1;
      const angle = id * 2.39996;
      const rad = 28 + (id % 5) * 12;
      const hx = Math.max(195, Math.min(410, layout.cortexDesk.seatX + Math.cos(angle) * rad));
      const hy = Math.max(layout.wallHeight + 50, Math.min(310, layout.cortexDesk.seatY + Math.sin(angle) * (rad * 0.65)));
      this.paperBalls.push({ id, x: hx, y: hy, homeX: hx, homeY: hy, sucking: compacting, suckProgress: 0 });
    }
    if (!compacting && this.paperBalls.length > desired) {
      this.paperBalls.splice(desired);
    }
    if (compacting) {
      for (const b of this.paperBalls) b.sucking = true;
    }
  }

  private spawnBurst3D(wx: number, wy: number, wz: number, color: string, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const spd = 18 + Math.random() * 34;
      this.particles.push({
        wx,
        wy,
        wz,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 20 + Math.random() * 30,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.75,
        size: 3,
        color,
        kind: 'pixel',
      });
    }
  }

  private addTag3D(wx: number, wy: number, wz: number, text: string, color: string): void {
    this.tags.push({ wx, wy, wz, text: text.slice(0, 22), color, life: 1.6, maxLife: 1.6 });
    if (this.tags.length > 10) this.tags.shift();
  }

  private measure(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.floor(rect.width);
    const h = Math.floor(rect.height);
    if (w <= 0 || h <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w !== this.width || h !== this.height || dpr !== this.dpr) {
      this.width = w;
      this.height = h;
      this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      if (!this.userZoomed) this.fitToBounds(true);
    }
  }

  private pickEntityAtScreen(clientX: number, clientY: number): number {
    const rs = this.activeResScale;
    const fb = rs === 2 ? this.fbHi : this.fbLo;
    const { vx, vy } = this.screenToVirtual(clientX, clientY, rs);
    const px = Math.floor(vx);
    const py = Math.floor(vy);
    if (px < 0 || px >= fb.width || py < 0 || py >= fb.height) return -1;
    return fb.entityId[py * fb.width + px];
  }

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.audio?.unlock();
    this.dragMoved = false;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;

    if (e.button === 2 || e.shiftKey) {
      this.dragMode = 'orbit';
      this.dragOriginYaw = this.targetCamYaw;
      this.dragOriginPitch = this.targetCamPitch;
    } else {
      this.dragMode = 'pan';
      this.dragOriginX = this.targetPanX;
      this.dragOriginY = this.targetPanY;
    }
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.dragMode !== 'none') {
      const dx = e.clientX - this.dragStartX;
      const dy = e.clientY - this.dragStartY;
      if (Math.hypot(dx, dy) > 4) this.dragMoved = true;

      if (this.dragMode === 'orbit') {
        this.targetCamYaw = this.dragOriginYaw + dx * 0.0085;
        this.targetCamPitch = Math.max(0.42, Math.min(1.0, this.dragOriginPitch + dy * 0.0045));
        this.canvas.style.cursor = 'ew-resize';
      } else {
        this.targetPanX = this.dragOriginX + dx;
        this.targetPanY = this.dragOriginY + dy;
        this.panX = this.targetPanX;
        this.panY = this.targetPanY;
        this.canvas.style.cursor = 'grabbing';
      }
      return;
    }

    const eid = this.pickEntityAtScreen(e.clientX, e.clientY);
    this.hoveredEntityId = eid;
    this.canvas.style.cursor = eid >= 10 ? 'pointer' : 'grab';
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const mode = this.dragMode;
    if (mode === 'none') return;
    this.dragMode = 'none';
    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (!this.dragMoved && mode === 'pan') {
      const eid = this.pickEntityAtScreen(e.clientX, e.clientY);
      const rec = eid >= 0 ? this.entities[eid] : undefined;
      if (rec?.ambient?.kind === 'coffee') {
        this.triggerAmbientCoffee(rec.ambient.wx, rec.ambient.wy);
        return;
      }
      if (rec?.ambient?.kind === 'cat') {
        this.triggerAmbientPetCat(rec.ambient.wx, rec.ambient.wy);
        return;
      }
      if (rec?.ambient?.kind === 'lucky_cat') {
        this.triggerAmbientLuckyCat(rec.ambient.wx, rec.ambient.wy);
        return;
      }
      if (rec?.ambient?.kind === 'monstera') {
        this.triggerAmbientMonstera(rec.ambient.idx, rec.ambient.wx, rec.ambient.wy);
        return;
      }
      if (rec?.ambient?.kind === 'treadmill') {
        this.triggerAmbientTreadmill(rec.ambient.wx, rec.ambient.wy);
        return;
      }
      if (rec?.ambient?.kind === 'barbell') {
        this.triggerAmbientBarbell(rec.ambient.wx, rec.ambient.wy);
        return;
      }
      if (rec?.ambient?.kind === 'basketball') {
        this.triggerBasketballShot(154, 102);
        return;
      }
      if (rec?.ambient?.kind === 'custom_vox' && this.customVox) {
        this.customVox.spinTimer = 2.0;
        this.audio?.playTypingTick();
        this.addTag3D(rec.ambient.wx, rec.ambient.wy, 48, `${this.customVox.name}.vox ✦`, this.palette.gold);
        return;
      }
      if (rec?.ambient?.kind === 'lamp') {
        this.onAmbientInteract?.('toggle_lamp');
        return;
      }
      const sel = rec?.selection ?? null;
      this.selection = sel;
      this.onSelect?.(sel);
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.userZoomed = true;
    const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
    this.targetCamZoom = Math.max(0.75, Math.min(4.2, this.targetCamZoom * factor));
  };

  private handleDblClick = (): void => {
    this.resetCamera();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) return;
    if (e.key === 'q' || e.key === 'Q' || e.key === 'ArrowLeft') {
      this.orbitBy(-Math.PI / 6);
    } else if (e.key === 'e' || e.key === 'E' || e.key === 'ArrowRight') {
      this.orbitBy(Math.PI / 6);
    } else if (e.key === 'r' || e.key === 'R') {
      this.resetCamera();
    }
  };

  private bindEvents(): void {
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.measure());
      this.resizeObserver.observe(this.canvas);
    }
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    this.canvas.addEventListener('dblclick', this.handleDblClick);
    window.addEventListener('keydown', this.handleKeyDown);
  }

  private unbindEvents(): void {
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    this.canvas.removeEventListener('dblclick', this.handleDblClick);
    window.removeEventListener('keydown', this.handleKeyDown);
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;
    this.elapsedSec += dt;

    this.stepSimulation(dt);
    this.render();

    this.rafId = requestAnimationFrame(this.loop);
  };

  private stepSimulation(dt: number): void {
    const lerp = 1 - Math.exp(-9 * dt);
    if (Math.abs(this.targetCamYaw - this.camYaw) < 0.0015) {
      this.camYaw = this.targetCamYaw;
    } else {
      this.camYaw += (this.targetCamYaw - this.camYaw) * lerp;
    }
    if (Math.abs(this.targetCamPitch - this.camPitch) < 0.0015) {
      this.camPitch = this.targetCamPitch;
    } else {
      this.camPitch += (this.targetCamPitch - this.camPitch) * lerp;
    }
    this.panX += (this.targetPanX - this.panX) * lerp;
    this.panY += (this.targetPanY - this.panY) * lerp;
    if (Math.abs(this.targetCamZoom - this.camZoom) < 0.006) {
      this.camZoom = this.targetCamZoom;
    } else {
      this.camZoom += (this.targetCamZoom - this.camZoom) * lerp;
    }

    // Adaptive 1080p <-> 540p resolution state machine
    const isCameraOrbiting =
      this.dragMode === 'orbit' ||
      Math.abs(this.targetCamYaw - this.camYaw) > 0.002 ||
      Math.abs(this.targetCamPitch - this.camPitch) > 0.002;
    if (isCameraOrbiting) {
      this.cameraQuietSec = 0;
      if (this.activeResScale !== 1) {
        this.activeResScale = 1;
        this.hoveredEntityId = -1;
        this.onQualityModeChange?.('540p');
      }
    } else {
      this.cameraQuietSec = Math.min(1, this.cameraQuietSec + dt);
      if (this.cameraQuietSec >= CAMERA_SETTLE_SEC && this.activeResScale !== 2) {
        this.activeResScale = 2;
        this.hoveredEntityId = -1;
        this.onQualityModeChange?.('1080p');
      }
    }

    if (this.shakeTrauma > 0) this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.0);
    if (this.doorOpenTimer > 0) this.doorOpenTimer = Math.max(0, this.doorOpenTimer - dt);
    if (this.coffeeBrewTimer > 0) this.coffeeBrewTimer = Math.max(0, this.coffeeBrewTimer - dt);
    if (this.catHappyTimer > 0) this.catHappyTimer = Math.max(0, this.catHappyTimer - dt);
    if (this.luckyCatWaveTimer > 0) this.luckyCatWaveTimer = Math.max(0, this.luckyCatWaveTimer - dt);
    if (this.treadmillRunTimer > 0) this.treadmillRunTimer = Math.max(0, this.treadmillRunTimer - dt);
    if (this.barbellPumpTimer > 0) this.barbellPumpTimer = Math.max(0, this.barbellPumpTimer - dt);
    if (this.hoopSwishTimer > 0) this.hoopSwishTimer = Math.max(0, this.hoopSwishTimer - dt);
    if (this.idleShootCooldown > 0) this.idleShootCooldown = Math.max(0, this.idleShootCooldown - dt);

    // Step live 3D parabolic basketball jump-shot!
    if (this.basketballShot) {
      this.basketballShot.progress += dt * 0.78;
      if (!this.basketballShot.swished && this.basketballShot.progress >= 0.62) {
        this.basketballShot.swished = true;
        this.hoopSwishTimer = 0.65;
        this.audio?.playTurnComplete();
        const cheer = HOOP_CHEERS[this.hoopCheerIdx % HOOP_CHEERS.length];
        this.hoopCheerIdx += 1;
        this.spawnBurst3D(HOOP_RIM_WX, HOOP_RIM_WY, 40, this.palette.gold, 14);
        this.addTag3D(HOOP_RIM_WX - 6, HOOP_RIM_WY, 58, cheer, this.palette.gold);
      }
      if (this.basketballShot.progress >= 1.15) {
        this.basketballShot = null;
      }
    }

    if (this.customVox && this.customVox.spinTimer > 0) {
      this.customVox.spinTimer = Math.max(0, this.customVox.spinTimer - dt);
    }
    for (let i = 0; i < this.monsteraWiggleTimers.length; i += 1) {
      if (this.monsteraWiggleTimers[i] > 0) {
        this.monsteraWiggleTimers[i] = Math.max(0, this.monsteraWiggleTimers[i] - dt);
      }
    }
    if (this.stampBanner) {
      this.stampBanner.life -= dt;
      if (this.stampBanner.life <= 0) this.stampBanner = null;
    }
    if (this.questClearBanner) {
      this.questClearBanner.life -= dt;
      if (this.questClearBanner.life <= 0) this.questClearBanner = null;
    }

    if (this.layout && this.snapshot) {
      for (const bot of this.snapshot.bots) {
        const actor = this.actors.get(bot.id);
        if (!actor) continue;
        const prevExitStage = actor.exitStage;
        updateActorBehavior(actor, bot, this.layout, dt, this.elapsedSec);
        if (actor.exitStage === 'leaving' && prevExitStage !== 'leaving') {
          this.doorOpenTimer = Math.max(this.doorOpenTimer, 2.4);
        }
        if (actor.exitStage === 'gone') continue;

        // Idle agents playing half-court basketball or working out in the gym trigger real equipment animations!
        if (bot.phase === 'idle' || bot.phase === 'completed') {
          if (actor.idleActivity === 'basketball' && actor.pose === 'cheer' && this.idleShootCooldown <= 0 && !this.basketballShot) {
            const aw = this.layoutToWorld(actor.x, actor.y);
            this.triggerBasketballShot(aw.wx + 8, aw.wy);
            this.idleShootCooldown = 3.2;
          } else if (actor.idleActivity === 'gym' && actor.pose === 'work') {
            if (actor.x < 115) {
              this.treadmillRunTimer = Math.max(this.treadmillRunTimer, 0.4);
            } else {
              this.barbellPumpTimer = Math.max(this.barbellPumpTimer, 0.4);
            }
          }
        }

        if (actor.pose === 'work' && (bot.phase === 'streaming' || (this.livePulse?.velocity ?? 0) > 20)) {
          if (Math.random() < dt * 2.5) this.audio?.playTypingTick();
        }
        if (actor.pose === 'sleep' && Math.random() < dt * 1.1) {
          const wp = this.layoutToWorld(actor.x, actor.y);
          this.particles.push({
            wx: wp.wx + 5,
            wy: wp.wy,
            wz: 42,
            vx: 5,
            vy: 0,
            vz: 14,
            life: 1.2,
            maxLife: 1.2,
            size: 3,
            color: this.palette.cyan,
            kind: 'zzz',
          });
        }
        if (bot.activeTools.some((t) => t.category === 'shell') && Math.random() < dt * 6) {
          const computePod = this.layout.stations.find((s) => s.portal.kind === 'shell');
          if (computePod) {
            const fp = this.layoutToWorld(computePod.x + computePod.w / 2, computePod.y + computePod.h / 2);
            this.particles.push({
              wx: fp.wx + (Math.random() - 0.5) * 14,
              wy: fp.wy + (Math.random() - 0.5) * 14,
              wz: 26,
              vx: (Math.random() - 0.5) * 20,
              vy: (Math.random() - 0.5) * 20,
              vz: 20 + Math.random() * 20,
              life: 0.45,
              maxLife: 0.45,
              size: 3,
              color: Math.random() > 0.4 ? this.palette.cyan : this.palette.green,
              kind: 'pixel',
            });
          }
        }
      }

      const pressX = this.layout.compactorPress.x + this.layout.compactorPress.w / 2;
      const pressY = this.layout.compactorPress.y + this.layout.compactorPress.h / 2;
      for (let i = this.paperBalls.length - 1; i >= 0; i -= 1) {
        const ball = this.paperBalls[i];
        if (ball.sucking) {
          ball.suckProgress += dt * 1.3;
          const t = Math.min(1, ball.suckProgress);
          const swirl = (1 - t) * 18;
          ball.x = ball.homeX + (pressX - ball.homeX) * t + Math.cos(t * 10 + ball.id) * swirl;
          ball.y = ball.homeY + (pressY - ball.homeY) * t + Math.sin(t * 10 + ball.id) * swirl;
          if (t >= 1) {
            const cp = this.layoutToWorld(pressX, pressY);
            this.spawnBurst3D(cp.wx, cp.wy, 24, this.palette.purple, 3);
            this.paperBalls.splice(i, 1);
          }
        }
      }

      for (let i = this.pigeons.length - 1; i >= 0; i -= 1) {
        this.pigeons[i].progress += dt * 0.85;
        if (this.pigeons[i].progress >= 2) this.pigeons.splice(i, 1);
      }
    }

    for (let i = this.flyingPackets.length - 1; i >= 0; i -= 1) {
      const pkt = this.flyingPackets[i];
      pkt.progress += dt * 1.3;
      if (pkt.progress >= 1) {
        this.spawnBurst3D(pkt.toWx, pkt.toWy, 28, this.palette.cyan, 8);
        this.flyingPackets.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.wx += p.vx * dt;
      p.wy += p.vy * dt;
      p.wz += p.vz * dt;
      if (p.kind === 'pixel') p.vz -= 64 * dt;
    }

    for (let i = this.tags.length - 1; i >= 0; i -= 1) {
      const tag = this.tags[i];
      tag.life -= dt;
      tag.wz += 14 * dt;
      if (tag.life <= 0) this.tags.splice(i, 1);
    }
  }

  private registerEntity(rec: EntityRecord): number {
    const id = this.entities.length;
    this.entities.push(rec);
    return id;
  }

  /**
   * Renders Silicon Valley Loft Floor (Oak Planks + Nordic Rug + Southwest Rubber Gym Mat
   * + Southeast Golden Maple Half-Court Basketball with 3-Pt Arc & Blue Painted Key!)
   * + Plinth + Cutaway Loft Walls (Black-Steel Grid Windows + Frameless Glass Sprint Whiteboard!)
   */
  private renderArchitectureInto(
    fb: VoxelFrameBuffer,
    rs: 1 | 2,
    pal: PixelGuildPalette,
    snapshot: FactorySnapshot,
    lights: readonly PointLight3D[],
    questBoardEntityId: number,
    lampEntityId: number,
  ): { bounds: PixelBounds; questBoardRect?: PixelBounds; lampRect?: PixelBounds } {
    fb.clear(hexToAbgr(pal.voidBg));

    const w = fb.width;
    const h = fb.height;
    const invRs = 1 / rs;
    const cosY = Math.cos(this.camYaw);
    const sinY = Math.sin(this.camYaw);
    const sinP = Math.sin(this.camPitch);
    const cosP = Math.cos(this.camPitch);
    const invSinP = 1 / Math.max(0.28, sinP);
    const cx = w * 0.5;
    const cy = h * 0.54;
    const doorOpen = this.doorOpenTimer > 0;
    const isDark = this.theme === 'dark';

    const floorA = hexToAbgr(pal.floorA);
    const floorB = hexToAbgr(pal.floorB);
    const floorC = hexToAbgr(pal.floorC);
    const floorGrain = hexToAbgr(pal.floorGrain);
    const floorGroove = hexToAbgr(pal.floorGroove);
    const rugBorder = hexToAbgr(pal.rugBorder);
    const rugMain = hexToAbgr(pal.rugMain);
    const rugPattern = hexToAbgr(pal.rugPattern);
    const rugCenter = hexToAbgr(pal.rugCenter);
    const goldAbgr = hexToAbgr(pal.gold);

    // Basketball Half-Court Golden Maple + Warriors Blue Key + Crisp White Lines
    const courtMapleA = hexToAbgr(isDark ? '#8b6339' : '#e0aa64');
    const courtMapleB = hexToAbgr(isDark ? '#7f5932' : '#d59d56');
    const courtGroove = hexToAbgr(isDark ? '#664525' : '#bf8742');
    const courtPaint = hexToAbgr(isDark ? '#1e3f8a' : '#2563eb');
    const courtPaintTrim = hexToAbgr(isDark ? '#17316e' : '#1d4ed8');
    const courtLine = hexToAbgr(isDark ? '#e2e8f0' : '#ffffff');

    // Silicon Valley Mini Gym Interlocking Rubber Mat Colors
    const gymMatA = hexToAbgr(isDark ? '#1b202b' : '#353d4d');
    const gymMatB = hexToAbgr(isDark ? '#202633' : '#3e4759');
    const gymSeam = hexToAbgr(isDark ? '#12161f' : '#262c38');
    const gymBorder = hexToAbgr(isDark ? '#38bdf8' : '#0284c7');
    const gymFleck = hexToAbgr(isDark ? '#475569' : '#94a3b8');

    const plinthTop = hexToAbgr(pal.woodHighlight);
    const plinthMid = hexToAbgr(pal.woodMid);
    const plinthFace = hexToAbgr(pal.woodDark);
    const plinthDeep = hexToAbgr(pal.woodDeep);
    const wallPlaster = hexToAbgr(pal.wallFace);
    const wallBeam = hexToAbgr(pal.wallBeam);
    const wallCrown = hexToAbgr(pal.wallTop);
    const wallTrim = hexToAbgr(pal.wallTrim);
    const baseboard = hexToAbgr(pal.baseboard);
    const skyTop = hexToAbgr(pal.windowSkyTop);
    const skyBot = hexToAbgr(pal.windowSkyBot);
    const boardBg = hexToAbgr(isDark ? '#1b263b' : '#f8fafc');
    const boardFrame = hexToAbgr(isDark ? '#64748b' : '#94a3b8');
    const boardDiv = hexToAbgr(isDark ? '#334155' : '#cbd5e1');
    const noteWhite = hexToAbgr(isDark ? '#e2e8f0' : '#334155');
    const noteGreen = hexToAbgr(pal.green);
    const noteGold = hexToAbgr(pal.gold);
    const doorGlass = hexToAbgr(isDark ? '#1e3a5f' : '#bae6fd');
    const doorGlow = hexToAbgr('#fde68a');
    const aluFrame = hexToAbgr('#94a3b8');

    const cornersFloor = [
      this.worldToVirtual(-FLOOR_HALF_W, -FLOOR_HALF_D, 0, rs),
      this.worldToVirtual(FLOOR_HALF_W, -FLOOR_HALF_D, 0, rs),
      this.worldToVirtual(FLOOR_HALF_W, FLOOR_HALF_D, 0, rs),
      this.worldToVirtual(-FLOOR_HALF_W, FLOOR_HALF_D, 0, rs),
    ];
    const minPx = Math.max(1, Math.floor(Math.min(...cornersFloor.map((c) => c.vx))) - 2 * rs);
    const maxPx = Math.min(w - 2, Math.ceil(Math.max(...cornersFloor.map((c) => c.vx))) + 2 * rs);
    const minPyFloor = Math.max(1, Math.floor(Math.min(...cornersFloor.map((c) => c.vy))) - 2 * rs);
    const maxPyFloor = Math.min(h - 2, Math.ceil(Math.max(...cornersFloor.map((c) => c.vy))) + 2 * rs);

    const bounds: PixelBounds = {
      minX: Math.max(1, minPx - 14 * rs),
      maxX: Math.min(w - 2, maxPx + 14 * rs),
      minY: Math.max(1, Math.floor(minPyFloor - WALL_H * cosP * rs - 26 * rs)),
      maxY: Math.min(h - 2, Math.ceil(maxPyFloor + PLINTH_DEPTH * cosP * rs + 14 * rs)),
    };

    // Center Nordic Acoustic Rug bounds (`wx ∈ [-94, +64], wy ∈ [-76, +14]`)
    const rugMinX = -94;
    const rugMaxX = 64;
    const rugMinY = -76;
    const rugMaxY = 14;

    const dColor = fb.color;
    const dDepth = fb.depth;
    const dEnt = fb.entityId;

    // ---- 1. True 1080p Multi-Zone Studio Floor (Half-Court Basketball + Rubber Gym + Nordic Rug + Oak Loft) ----
    for (let py = minPyFloor; py <= maxPyFloor; py += 1) {
      const ry = (py + 0.5 - cy) * invRs * invSinP;
      const depth = ry * cosP * rs;
      const rySinY = ry * sinY;
      const ryCosY = ry * cosY;
      const row = py * w;

      for (let px = minPx; px <= maxPx; px += 1) {
        const rx = (px + 0.5 - cx) * invRs;
        const wx = rx * cosY + rySinY;
        if (wx < -FLOOR_HALF_W || wx > FLOOR_HALF_W) continue;
        const wy = -rx * sinY + ryCosY;
        if (wy < -FLOOR_HALF_D || wy > FLOOR_HALF_D) continue;

        const idx = row + px;
        if (depth <= dDepth[idx]) continue;

        let col: number;
        const awx = Math.abs(wx);
        const awy = Math.abs(wy);

        if (wx >= COURT_MIN_X && wx <= COURT_MAX_X && wy >= COURT_MIN_Y && wy <= COURT_MAX_Y) {
          // ---- SOUTHEAST INDOOR HALF-COURT BASKETBALL ----
          const cMinX = COURT_MIN_X + 6;
          const cMaxX = COURT_MAX_X - 4;
          const cMinY = COURT_MIN_Y + 6;
          const cMaxY = COURT_MAX_Y - 6;
          const keyMinX = 176;
          const keyMinY = 77;
          const keyMaxY = 125;
          const centerY = 101;
          const rimX = 240;

          // Base golden maple court strips
          const stripRow = Math.floor((wy - COURT_MIN_Y) / 7);
          const stripOff = (stripRow % 3) * 18;
          const inStripY = ((wy - COURT_MIN_Y) % 7 + 7) % 7;
          const inStripX = (((wx + stripOff) % 44) + 44) % 44;
          if (inStripY < 0.7 || inStripX < 0.7) {
            col = courtGroove;
          } else {
            col = (stripRow + Math.floor((wx + stripOff) / 44)) % 2 === 0 ? courtMapleA : courtMapleB;
          }

          // Royal-blue painted key / free-throw lane
          if (wx >= keyMinX && wx <= cMaxX && wy >= keyMinY && wy <= keyMaxY) {
            col = (Math.floor(wx) ^ Math.floor(wy)) % 9 === 0 ? courtPaintTrim : courtPaint;
          }

          // Crisp 1080p White Court Lines!
          const lineW = 1.9;
          const onOuterRect =
            wx >= cMinX &&
            wx <= cMaxX &&
            wy >= cMinY &&
            wy <= cMaxY &&
            (wx - cMinX < lineW || cMaxX - wx < lineW || wy - cMinY < lineW || cMaxY - wy < lineW);

          const onKeyBorder =
            wx >= keyMinX &&
            wx <= cMaxX &&
            wy >= keyMinY &&
            wy <= keyMaxY &&
            (wx - keyMinX < lineW || wy - keyMinY < lineW || keyMaxY - wy < lineW);

          // Free-throw lane hash ticks along side of key
          const onKeyHash =
            (Math.abs(wy - (keyMinY - 2.4)) < 1.5 || Math.abs(wy - (keyMaxY + 2.4)) < 1.5) &&
            (Math.abs(wx - 196) < 1.1 || Math.abs(wx - 212) < 1.1 || Math.abs(wx - 228) < 1.1);

          // Free-throw circle (centered at x = keyMinX, y = centerY, r = 24)
          const ftDist = Math.hypot(wx - keyMinX, wy - centerY);
          const onFtCircle =
            Math.abs(ftDist - 24) < 1.5 &&
            (wx <= keyMinX || Math.floor((Math.atan2(wy - centerY, wx - keyMinX) + 4) * 5) % 2 === 0);

          // 3-Point Arc (centered at rimX, centerY, r = 104) + corner-3 straight sidelines
          const threeDist = Math.hypot(wx - rimX, wy - centerY);
          const cornerYTop = cMinY + 10;
          const cornerYBot = cMaxY - 10;
          const onThreeArc =
            wx <= rimX - 24 &&
            wy >= cornerYTop &&
            wy <= cornerYBot &&
            Math.abs(threeDist - 108) < 1.7;
          const onCornerThree =
            wx >= rimX - 26 &&
            wx <= cMaxX &&
            (Math.abs(wy - cornerYTop) < 1.6 || Math.abs(wy - cornerYBot) < 1.6);

          // Restricted area arc right beneath the hoop (r = 16)
          const onRestricted = wx <= rimX && Math.abs(threeDist - 16) < 1.4;

          // Center half-court arc accent on the west baseline of the half-court
          const halfCircleDist = Math.hypot(wx - cMinX, wy - centerY);
          const onHalfCourtCircle = wx >= cMinX && Math.abs(halfCircleDist - 22) < 1.5;

          if (
            onOuterRect ||
            onKeyBorder ||
            onKeyHash ||
            onFtCircle ||
            onThreeArc ||
            onCornerThree ||
            onRestricted ||
            onHalfCourtCircle
          ) {
            col = courtLine;
          }
        } else if (wx >= GYM_MIN_X && wx <= GYM_MAX_X && wy >= GYM_MIN_Y && wy <= GYM_MAX_Y) {
          // ---- SOUTHWEST SILICON VALLEY MINI GYM RUBBER MAT ----
          const onGymBorder =
            wx - GYM_MIN_X < 2.2 || GYM_MAX_X - wx < 2.2 || wy - GYM_MIN_Y < 2.2 || GYM_MAX_Y - wy < 2.2;
          const tileX = ((wx - GYM_MIN_X) % 26 + 26) % 26;
          const tileY = ((wy - GYM_MIN_Y) % 26 + 26) % 26;
          if (onGymBorder) {
            col = gymBorder;
          } else if (tileX < 0.9 || tileY < 0.9) {
            col = gymSeam;
          } else {
            const hash = ((Math.floor(wx * 2) * 73 ^ Math.floor(wy * 2) * 151) & 31);
            if (hash === 0) col = gymFleck;
            else col = (Math.floor((wx - GYM_MIN_X) / 26) + Math.floor((wy - GYM_MIN_Y) / 26)) % 2 === 0 ? gymMatA : gymMatB;
          }
        } else if (wx >= rugMinX && wx <= rugMaxX && wy >= rugMinY && wy <= rugMaxY) {
          // ---- CENTER NORDIC ACOUSTIC STUDIO RUG ----
          const dxEdge = Math.min(wx - rugMinX, rugMaxX - wx);
          const dyEdge = Math.min(wy - rugMinY, rugMaxY - wy);
          const edge = Math.min(dxEdge, dyEdge);
          if (edge < 2.6) {
            col = rugBorder;
          } else if (edge < 8.5) {
            col = rugMain;
          } else {
            // Subtle modern diagonal weave texture
            const diag = Math.floor(wx + wy) & 7;
            col = diag === 0 ? rugPattern : rugCenter;
          }
        } else {
          // ---- SCANDINAVIAN LOFT HARDWOOD FLOOR PLANKS ----
          const plankRow = Math.floor((wy + FLOOR_HALF_D) / 13);
          const plankOff = (plankRow % 3) * 22;
          const localX = wx + FLOOR_HALF_W + plankOff;
          const plankCol = Math.floor(localX / 58);
          const inY = ((wy + FLOOR_HALF_D) % 13 + 13) % 13;
          const inX = ((localX % 58) + 58) % 58;
          if (inY < 0.9 || inX < 0.9) {
            col = floorGroove;
          } else if (inY > 4.8 && inY < 5.8 && inX > 12 && inX < 40 && (plankCol & 1) === 0) {
            col = floorGrain;
          } else {
            const hval = Math.abs(plankRow * 17 + plankCol * 31) % 5;
            col = hval === 0 ? floorC : hval % 2 === 0 ? floorA : floorB;
          }
        }

        if (FLOOR_HALF_W - awx < 7 || FLOOR_HALF_D - awy < 7) {
          col = darkenAbgr(col, 0.82, 5);
        }

        // Diagonal Volumetric Loft Window Sunbeams / Bay Area Moonlight Shafts
        if (wy > -FLOOR_HALF_D && wy < -FLOOR_HALF_D + 90) {
          const distFromWall = wy + FLOOR_HALF_D;
          const slantX = wx - distFromWall * 0.34;
          const inWin = (slantX > -206 && slantX < -108) || (slantX > 108 && slantX < 206);
          if (inWin) {
            const fade = (1 - distFromWall / 90) * (isDark ? 0.2 : 0.28);
            col = addLightTintAbgr(
              col,
              isDark ? 115 : 255,
              isDark ? 175 : 246,
              isDark ? 255 : 204,
              fade,
              px,
              py,
            );
          }
        }

        for (let li = 0; li < lights.length; li += 1) {
          const lt = lights[li];
          const d2 = (wx - lt.wx) * (wx - lt.wx) + (wy - lt.wy) * (wy - lt.wy);
          const r2 = lt.radius * lt.radius;
          if (d2 < r2) {
            const norm = 1 - Math.sqrt(d2) / lt.radius;
            const falloff = norm * norm * lt.intensity;
            col = addLightTintAbgr(col, lt.r, lt.g, lt.b, falloff, px, py);
          }
        }

        dDepth[idx] = depth;
        dColor[idx] = col;
        dEnt[idx] = 0;
      }
    }

    // ---- 2. High-density vertical wall & plinth quad scanner ----
    const drawVerticalQuad = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      zBot: number,
      zTop: number,
      entityId: number,
      shadeFn: (u: number, z: number, spanLen: number) => { col: number; emissive?: boolean },
    ) => {
      const spanLen = Math.hypot(x1 - x0, y1 - y0);
      if (spanLen < 1) return;
      const stepsU = Math.ceil(spanLen * 2.0 * rs);
      const stepsZ = Math.ceil((zTop - zBot) * Math.max(1.35, cosP * 1.75) * rs);
      for (let iu = 0; iu <= stepsU; iu += 1) {
        const u = iu / stepsU;
        const wx = x0 + (x1 - x0) * u;
        const wy = y0 + (y1 - y0) * u;
        const rx = wx * cosY - wy * sinY;
        const ry = wx * sinY + wy * cosY;
        const px = Math.floor(cx + rx * rs);
        if (px < 1 || px >= w - 1) continue;

        for (let iz = 0; iz <= stepsZ; iz += 1) {
          const z = zBot + ((zTop - zBot) * iz) / stepsZ;
          const py = Math.floor(cy + (ry * sinP - z * cosP) * rs);
          if (py < 1 || py >= h - 1) continue;
          const d = (ry * cosP + z * sinP) * rs;
          const idx = py * w + px;
          if (d <= dDepth[idx]) continue;
          const res = shadeFn(u, z, spanLen);
          dDepth[idx] = d;
          dColor[idx] = res.col;
          dEnt[idx] = entityId;
          fb.flags[idx] = res.emissive ? 1 : 0;
        }
      }
    };

    // ---- 3. Architectural Diorama Plinth Skirt ----
    const skirtShade = (sideDark: number) => (_u: number, z: number) => ({
      col:
        z > -1.6
          ? plinthTop
          : z > -4.4
            ? plinthMid
            : z < -PLINTH_DEPTH + 3.2
              ? plinthDeep
              : darkenAbgr(plinthFace, sideDark, 4),
    });
    if (-cosY > -0.05) {
      drawVerticalQuad(-FLOOR_HALF_W, -FLOOR_HALF_D, FLOOR_HALF_W, -FLOOR_HALF_D, -PLINTH_DEPTH, 0, 1, skirtShade(0.92));
    }
    if (cosY > -0.05) {
      drawVerticalQuad(-FLOOR_HALF_W, FLOOR_HALF_D, FLOOR_HALF_W, FLOOR_HALF_D, -PLINTH_DEPTH, 0, 1, skirtShade(1.0));
    }
    if (-sinY > -0.05) {
      drawVerticalQuad(-FLOOR_HALF_W, -FLOOR_HALF_D, -FLOOR_HALF_W, FLOOR_HALF_D, -PLINTH_DEPTH, 0, 1, skirtShade(0.84));
    }
    if (sinY > -0.05) {
      drawVerticalQuad(FLOOR_HALF_W, -FLOOR_HALF_D, FLOOR_HALF_W, FLOOR_HALF_D, -PLINTH_DEPTH, 0, 1, skirtShade(0.88));
    }

    // ---- 4. Silicon Valley Loft Cutaway Walls (Industrial Grid Windows + Frameless Glass Kanban Board) ----
    const northIsBack = cosY > 0.04;
    const southIsBack = -cosY > 0.04;
    const westIsBack = sinY > 0.04;
    const eastIsBack = -sinY > 0.04;
    const quests = snapshot.questItems.slice(0, 4);

    let questBoardRect: PixelBounds | undefined;
    let lampRect: PixelBounds | undefined;

    if (northIsBack) {
      drawVerticalQuad(-FLOOR_HALF_W, -FLOOR_HALF_D, FLOOR_HALF_W, -FLOOR_HALF_D, 0, WALL_H, 2, (u, z) => {
        const x = (u - 0.5) * (FLOOR_HALF_W * 2);

        // Frameless Glass Sprint Kanban Whiteboard (x ∈ [-58, +58], z ∈ [20, 54])
        if (Math.abs(x) <= 58 && z >= 20 && z <= 54) {
          if (Math.abs(x) > 55.5 || z < 22 || z > 52.5) return { col: boardFrame };
          const localX = x + 54;
          const localZ = 51 - z;
          // Subtle Kanban vertical column dividers
          if (Math.abs(localX - 36) < 0.9 || Math.abs(localX - 72) < 0.9) return { col: boardDiv };
          if (quests.length > 0) {
            const rowIdx = Math.floor((localZ - 3) / 6.0);
            const rowRem = (localZ - 3) % 6.0;
            const q = quests[rowIdx];
            if (q && rowRem >= 0.7 && rowRem <= 3.8) {
              // Sticky-note status badge + crisp task bar
              if (localX >= 5 && localX <= 11) {
                const dotCol =
                  q.status === 'completed' ? noteGreen : q.status === 'in_progress' ? noteGold : hexToAbgr('#38bdf8');
                return { col: dotCol, emissive: q.status === 'in_progress' };
              }
              const lineLen = Math.min(82, Math.max(22, q.title.length * 4.8));
              if (localX >= 15 && localX <= 15 + lineLen && rowRem >= 1.5 && rowRem <= 2.9) {
                return { col: q.status === 'completed' ? noteGreen : noteWhite };
              }
            }
          } else if (
            localZ >= 6 &&
            localZ <= 19 &&
            localX >= 14 &&
            localX <= 86 &&
            (Math.floor(localZ) === 9 || Math.floor(localZ) === 15)
          ) {
            return { col: noteWhite };
          }
          return { col: boardBg };
        }

        // Silicon Valley Floor-to-Ceiling Industrial Black-Steel Grid Loft Windows (ax ∈ [106, 206], z ∈ [16, 56])
        const ax = Math.abs(x);
        if (ax >= 106 && ax <= 206 && z >= 16 && z <= 56) {
          if (ax < 109.5 || ax > 202.5 || z < 19 || z > 53) return { col: wallBeam };
          // 3×2 Industrial Steel Grid Mullions
          if (Math.abs(ax - 139) < 1.6 || Math.abs(ax - 173) < 1.6 || Math.abs(z - 36) < 1.6) {
            return { col: wallBeam };
          }
          const isTop = z > 36;
          if (isDark) {
            // Bay Area / SF Night Skyline with glowing tech towers & stars
            if (isTop && ax > 118 && ax < 124 && z > 44 && z < 49) return { col: noteGold, emissive: true };
            if (isTop && Math.abs(ax - 186) < 1.8 && Math.abs(z - 45) < 1.8) return { col: noteWhite, emissive: true };
            if (!isTop && z < 31 && Math.floor(ax) % 13 < 8) {
              if (z > 22 && z < 29 && Math.floor(ax) % 13 === 4 && Math.floor(z) % 3 === 0) {
                return { col: noteGold, emissive: true };
              }
              return { col: hexToAbgr('#0f172a') };
            }
          } else if (isTop && ((ax > 116 && ax < 164 && z > 42 && z < 47) || (ax > 178 && ax < 196 && z > 45 && z < 49))) {
            return { col: hexToAbgr('#ffffff') };
          }
          return { col: isTop ? skyTop : skyBot };
        }

        // Minimalist Architectural Linear Wall Sconces at x = ±82, ±232
        if ((Math.abs(ax - 82) < 4.5 || Math.abs(ax - 232) < 4.5) && z >= 30 && z <= 46) {
          return { col: z >= 33 && z <= 43 ? doorGlow : aluFrame, emissive: z >= 33 && z <= 43 };
        }

        if (z > WALL_H - 3.6) return { col: wallCrown };
        if (z < 8.5) return { col: baseboard };
        if (z < 11) return { col: wallTrim };
        if (Math.abs(((x + FLOOR_HALF_W) % 94) - 47) < 2.4) return { col: wallTrim };
        return { col: wallPlaster };
      });

      const cbC = this.worldToVirtual(0, -FLOOR_HALF_D, 37, rs);
      const qMinX = Math.max(1, Math.floor(cbC.vx - 54 * rs));
      const qMaxX = Math.min(w - 2, Math.ceil(cbC.vx + 54 * rs));
      const qMinY = Math.max(1, Math.floor(cbC.vy - 24 * rs));
      const qMaxY = Math.min(h - 2, Math.ceil(cbC.vy + 24 * rs));
      questBoardRect = {
        minX: Math.max(1, qMinX - 2),
        maxX: Math.min(w - 2, qMaxX + 2),
        minY: Math.max(1, qMinY - 2),
        maxY: Math.min(h - 2, qMaxY + 2),
      };
      for (let py = qMinY; py <= qMaxY; py += 1) {
        const row = py * w;
        for (let px = qMinX; px <= qMaxX; px += 1) {
          if (dEnt[row + px] === 2) dEnt[row + px] = questBoardEntityId;
        }
      }

      for (const lx of [-232, -82, 82, 232]) {
        const lc = this.worldToVirtual(lx, -FLOOR_HALF_D, 38, rs);
        const lMinX = Math.max(1, Math.floor(lc.vx - 10 * rs));
        const lMaxX = Math.min(w - 2, Math.ceil(lc.vx + 10 * rs));
        const lMinY = Math.max(1, Math.floor(lc.vy - 10 * rs));
        const lMaxY = Math.min(h - 2, Math.ceil(lc.vy + 10 * rs));
        const r: PixelBounds = {
          minX: Math.max(1, lMinX - 2),
          maxX: Math.min(w - 2, lMaxX + 2),
          minY: Math.max(1, lMinY - 2),
          maxY: Math.min(h - 2, lMaxY + 2),
        };
        lampRect = lampRect ? unionBounds(lampRect, r) : r;
        for (let py = lMinY; py <= lMaxY; py += 1) {
          const row = py * w;
          for (let px = lMinX; px <= lMaxX; px += 1) {
            if (dEnt[row + px] === 2) dEnt[row + px] = lampEntityId;
          }
        }
      }
    }

    if (southIsBack) {
      drawVerticalQuad(-FLOOR_HALF_W, FLOOR_HALF_D, FLOOR_HALF_W, FLOOR_HALF_D, 0, WALL_H, 2, (u, z) => {
        const x = (u - 0.5) * (FLOOR_HALF_W * 2);
        const ax = Math.abs(x);
        // Frameless Glass Sliding Silicon Valley Studio Door
        if (ax <= 32 && z <= 46) {
          if (ax > 28 || z > 42.5) return { col: aluFrame };
          if (doorOpen) return { col: doorGlow, emissive: true };
          if (ax < 1.2) return { col: aluFrame };
          if (Math.abs(ax - 5.5) < 1.2 && z > 16 && z < 26) return { col: aluFrame };
          return { col: doorGlass };
        }
        if (z > WALL_H - 3.6) return { col: wallCrown };
        if (z < 8.5) return { col: baseboard };
        if (z < 11) return { col: wallTrim };
        if (Math.abs(((x + FLOOR_HALF_W) % 94) - 47) < 2.4) return { col: wallTrim };
        return { col: darkenAbgr(wallPlaster, 0.95, 2) };
      });
    }

    const sideWallShade = (shadeFactor: number) => (u: number, z: number) => {
      const y = (u - 0.5) * (FLOOR_HALF_D * 2);
      if (Math.abs(Math.abs(y) - 86) < 4.5 && z >= 30 && z <= 46) {
        return { col: z >= 33 && z <= 43 ? doorGlow : aluFrame, emissive: z >= 33 && z <= 43 };
      }
      if (z > WALL_H - 3.6) return { col: wallCrown };
      if (z < 8.5) return { col: baseboard };
      if (z < 11) return { col: wallTrim };
      if (Math.abs(((y + FLOOR_HALF_D) % 88) - 44) < 2.4) return { col: wallTrim };
      return { col: darkenAbgr(wallPlaster, shadeFactor, 4) };
    };

    if (westIsBack) {
      drawVerticalQuad(-FLOOR_HALF_W, -FLOOR_HALF_D, -FLOOR_HALF_W, FLOOR_HALF_D, 0, WALL_H, 2, sideWallShade(0.9));
    }
    if (eastIsBack) {
      drawVerticalQuad(FLOOR_HALF_W, -FLOOR_HALF_D, FLOOR_HALF_W, FLOOR_HALF_D, 0, WALL_H, 2, sideWallShade(0.86));
    }

    return { bounds, questBoardRect, lampRect };
  }

  private buildPointLights(layout: PixelRoomLayout, snapshot: FactorySnapshot): { lights: PointLight3D[]; forgeActive: boolean } {
    const lights: PointLight3D[] = [];
    const warmRgb = hexToRgb(this.theme === 'dark' ? '#ffca6b' : '#fff5cf');
    for (const lx of [-232, -82, 82, 232]) {
      lights.push({
        wx: lx,
        wy: -FLOOR_HALF_D + 18,
        r: warmRgb.r,
        g: warmRgb.g,
        b: warmRgb.b,
        radius: 96,
        intensity: this.theme === 'dark' ? 0.3 : 0.12,
      });
    }
    // Center Core Engineering Desk ambient glow
    lights.push({
      wx: -16,
      wy: -36,
      r: snapshot.isRunning ? 70 : warmRgb.r,
      g: snapshot.isRunning ? 195 : warmRgb.g,
      b: snapshot.isRunning ? 255 : warmRgb.b,
      radius: snapshot.isRunning ? 124 : 90,
      intensity: this.theme === 'dark' ? 0.28 : 0.1,
    });
    // Indoor Half-Court Basketball overhead warm arena spotlight!
    lights.push({
      wx: 178,
      wy: 100,
      r: 255,
      g: 234,
      b: 186,
      radius: 118,
      intensity: this.theme === 'dark' ? 0.28 : 0.12,
    });
    // Mini Gym subtle crisp overhead spotlight
    lights.push({
      wx: -186,
      wy: 108,
      r: 130,
      g: 210,
      b: 255,
      radius: 96,
      intensity: this.theme === 'dark' ? 0.2 : 0.08,
    });

    const computeSt = layout.stations.find((s) => s.portal.kind === 'shell');
    const forgeActive = Boolean(computeSt && computeSt.portal.activeCount > 0);
    if (computeSt) {
      const fp = this.layoutToWorld(computeSt.x + computeSt.w / 2, computeSt.y + computeSt.h / 2);
      lights.push({
        wx: fp.wx,
        wy: fp.wy,
        r: 56,
        g: 189,
        b: 248,
        radius: forgeActive ? 112 : 72,
        intensity: forgeActive ? 0.42 : 0.18,
      });
    }
    return { lights, forgeActive };
  }

  /** Compute live 3D position of the interactive orange basketball (resting vs parabolic 3-pointer!). */
  private getBasketballPosition(layout: PixelRoomLayout): { wx: number; wy: number; wz: number; spin: number } {
    const rest = this.layoutToWorld(layout.basketballCourt.ballX, layout.basketballCourt.ballY);
    if (!this.basketballShot) {
      const dribble = Math.abs(Math.sin(this.elapsedSec * 2.4)) * 3.5;
      return { wx: rest.wx, wy: rest.wy, wz: dribble, spin: this.elapsedSec * 0.6 };
    }
    const s = this.basketballShot;
    const t = s.progress;
    if (t <= 0.62) {
      const u = t / 0.62;
      const wx = s.fromWx + (HOOP_RIM_WX - s.fromWx) * u;
      const wy = s.fromWy + (HOOP_RIM_WY - s.fromWy) * u;
      // High graceful 3-point parabola peaking at wz = 76 and swishing down into wz = 39!
      const wz = 12 * (1 - u) + 39 * u + 4 * 46 * u * (1 - u);
      return { wx, wy, wz, spin: t * 18 };
    }
    // Drop through net and bounce cleanly back toward the free-throw line!
    const v = Math.min(1, (t - 0.62) / 0.53);
    const wx = HOOP_RIM_WX + (rest.wx - HOOP_RIM_WX) * v * 0.65;
    const wy = HOOP_RIM_WY + (rest.wy - HOOP_RIM_WY) * v * 0.45;
    let wz: number;
    if (v < 0.36) {
      const d = v / 0.36;
      wz = 39 * (1 - d * d);
    } else if (v < 0.72) {
      const b1 = (v - 0.36) / 0.36;
      wz = 4 * 16 * b1 * (1 - b1);
    } else {
      const b2 = (v - 0.72) / 0.28;
      wz = 4 * 6 * b2 * (1 - b2);
    }
    return { wx, wy, wz: Math.max(0, wz), spin: t * 14 };
  }

  /**
   * Fast 540p (`960×540`) render path used exclusively during active 360° camera orbit/tilt (~3-4ms!).
   */
  private render540pFrame(
    pal: PixelGuildPalette,
    layout: PixelRoomLayout,
    snapshot: FactorySnapshot,
    lights: readonly PointLight3D[],
    forgeActive: boolean,
    animF: number,
  ): void {
    const rs = 1 as const;
    this.entities = new Array(10).fill({});
    const questBoardEntityId = this.registerEntity({ selection: { kind: 'station', id: 'station:quest' } });
    const lampEntityId = this.registerEntity({ ambient: { kind: 'lamp' } });

    const doorOpen = this.doorOpenTimer > 0;
    const questSig = snapshot.questItems.slice(0, 4).map((q) => `${q.status[0]}${q.title.length}`).join(',');
    const archKey = `${Math.round(this.camYaw * 600)}:${Math.round(this.camPitch * 600)}:${this.theme}:${questSig}:${doorOpen ? 1 : 0}:${snapshot.isRunning ? 1 : 0}:${forgeActive ? 1 : 0}`;
    if (archKey !== this.staticArchKeyLo) {
      this.staticArchKeyLo = archKey;
      const res = this.renderArchitectureInto(
        this.staticFbLo,
        rs,
        pal,
        snapshot,
        lights,
        questBoardEntityId,
        lampEntityId,
      );
      this.staticBoundsLo = res.bounds;
    }

    this.fbLo.copyFrom(this.staticFbLo);
    const projectPt = (wx: number, wy: number, wz: number) => this.worldToVirtual(wx, wy, wz, rs);
    const shadowStrength = this.theme === 'dark' ? 0.7 : 0.76;

    const stampVoxel = (
      volKey: string,
      buildVol: () => VoxelVolume,
      wx: number,
      wy: number,
      wz: number,
      objYaw: number,
      entityId: number,
      castShadow = true,
    ) => {
      const stamp = this.stamps.getStamp(volKey, buildVol, this.camYaw, objYaw, this.camPitch, this.theme, rs);
      if (castShadow && wz <= 2) {
        this.fbLo.stampDirectionalShadow(stamp, wx, wy, objYaw, projectPt, SHADOW_DIR_X, SHADOW_DIR_Y, shadowStrength);
      }
      const proj = this.worldToVirtual(wx, wy, wz, rs);
      this.fbLo.blitStamp(stamp, proj.vx, proj.vy, proj.depth, entityId);
    };

    // Silicon Valley Gym Equipment & Basketball Hoop + Ball
    {
      const tm = layout.gymZone.treadmill;
      const wp = this.layoutToWorld(tm.x + tm.w / 2, tm.y + tm.h / 2);
      const run = this.treadmillRunTimer > 0;
      const eid = this.registerEntity({ ambient: { kind: 'treadmill', wx: wp.wx, wy: wp.wy } });
      stampVoxel(`gym:treadmill:${run ? 1 : 0}:${run ? animF % 3 : 0}`, () => buildTreadmillVolume(run, animF % 3), wp.wx, wp.wy, 0, -0.32, eid, true);
    }
    {
      const br = layout.gymZone.barbellRack;
      const wp = this.layoutToWorld(br.x + br.w / 2, br.y + br.h / 2);
      const pump = this.barbellPumpTimer > 0;
      const eid = this.registerEntity({ ambient: { kind: 'barbell', wx: wp.wx, wy: wp.wy } });
      stampVoxel(`gym:barbell:${pump ? 1 : 0}:${pump ? animF % 2 : 0}`, () => buildBarbellRackVolume(pump, animF % 2), wp.wx, wp.wy, 0, 0, eid, true);
    }
    {
      const db = layout.gymZone.dumbbellRack;
      const wp = this.layoutToWorld(db.x + db.w / 2, db.y + db.h / 2);
      const eid = this.registerEntity({ ambient: { kind: 'barbell', wx: wp.wx, wy: wp.wy } });
      stampVoxel('gym:dumbbells', () => buildDumbbellRackVolume(), wp.wx, wp.wy, 0, 0.2, eid, true);
    }
    {
      const swish = this.hoopSwishTimer > 0;
      const eid = this.registerEntity({ ambient: { kind: 'basketball', wx: HOOP_BASE_WX, wy: HOOP_RIM_WY } });
      stampVoxel(`court:hoop:${swish ? 1 : 0}`, () => buildBasketballHoopVolume(swish), HOOP_BASE_WX, HOOP_RIM_WY, 0, Math.PI / 2, eid, true);
    }
    {
      const bp = this.getBasketballPosition(layout);
      const eid = this.registerEntity({ ambient: { kind: 'basketball', wx: bp.wx, wy: bp.wy } });
      stampVoxel('court:ball', () => buildBasketballVolume(), bp.wx, bp.wy, bp.wz, bp.spin, eid, bp.wz <= 2);
    }

    // Studio Plants, Mascots & Core Stations
    layout.plants.forEach((pl, idx) => {
      const wp = this.layoutToWorld(pl.x + 11, pl.y + 18);
      const wiggle = this.monsteraWiggleTimers[idx] > 0;
      const swayF = wiggle ? Math.floor(this.elapsedSec * 14) % 2 : Math.floor(this.elapsedSec * 1.1 + idx) % 2;
      const eid = this.registerEntity({ ambient: { kind: 'monstera', idx, wx: wp.wx, wy: wp.wy } });
      stampVoxel(`vox:monstera:${swayF}`, () => buildMonsteraVolume(swayF), wp.wx, wp.wy, 0, idx * 1.4 + (wiggle ? Math.sin(this.elapsedSec * 22) * 0.25 : 0), eid, true);
    });

    {
      const cat = layout.guildCat;
      const wp = this.layoutToWorld(cat.x + cat.w / 2, cat.y + cat.h / 2);
      const waveFast = this.luckyCatWaveTimer > 0;
      const waveUp = waveFast ? Math.floor(this.elapsedSec * 8) % 2 === 0 : Math.floor(this.elapsedSec * 1.4) % 4 === 0;
      const eid = this.registerEntity({ ambient: { kind: 'lucky_cat', wx: wp.wx, wy: wp.wy } });
      stampVoxel(`vox:luckycat:${waveUp ? 1 : 0}`, () => buildLuckyCatVolume(waveUp), wp.wx + 6, wp.wy + 4, 0, -0.35, eid, true);
    }

    {
      const cm = layout.coffeeMachine;
      const wp = this.layoutToWorld(cm.x + cm.w + 26, cm.y + 18);
      const happy = this.catHappyTimer > 0;
      const cf = Math.floor(this.elapsedSec * (happy ? 7 : 1.8)) % 2;
      const eid = this.registerEntity({ ambient: { kind: 'cat', wx: wp.wx, wy: wp.wy } });
      stampVoxel(`cat:${happy ? 1 : 0}:${cf}`, () => buildGuildCatVolume(happy, cf), wp.wx, wp.wy, 0, -0.25, eid, true);
    }

    if (this.customVox) {
      const cv = this.customVox;
      const spin = cv.spinTimer > 0 ? this.elapsedSec * 3.5 : 0;
      const eid = this.registerEntity({ ambient: { kind: 'custom_vox', wx: -10, wy: 46 } });
      stampVoxel(`customvox:${cv.rev}`, () => cv.vol, -10, 46, 0, spin, eid, true);
    }

    {
      const cm = layout.coffeeMachine;
      const wp = this.layoutToWorld(cm.x + cm.w / 2, cm.y + cm.h / 2);
      const brewing = this.coffeeBrewTimer > 0;
      const eid = this.registerEntity({ ambient: { kind: 'coffee', wx: wp.wx, wy: wp.wy } });
      stampVoxel(`coffee:${brewing ? 1 : 0}:${brewing ? animF % 2 : 0}`, () => buildCoffeeBarVolume(brewing, animF % 2), wp.wx, wp.wy, 0, 0, eid, true);
    }

    {
      const sr = layout.serverRack;
      const wp = this.layoutToWorld(sr.x + sr.w / 2, sr.y + sr.h / 2);
      const eid = this.registerEntity({ selection: { kind: 'station', id: 'station:job' } });
      const jobSig = snapshot.jobs.slice(0, 4).map((j) => j.status[0]).join('');
      const hasRun = snapshot.jobs.some((j) => j.status === 'running');
      stampVoxel(`rack:${jobSig}:${hasRun ? animF % 2 : 0}`, () => buildServerRackVolume(snapshot.jobs, animF % 2), wp.wx, wp.wy, 0, 0, eid, true);
    }

    {
      const cd = layout.cortexDesk;
      const wp = this.layoutToWorld(cd.x + cd.w / 2, cd.y + cd.h / 2);
      const active = snapshot.isRunning || (this.livePulse?.velocity ?? 0) > 10;
      const err = snapshot.bots[0]?.phase === 'error';
      const eid = this.registerEntity({ selection: { kind: 'bot', id: 'main' } });
      stampVoxel(`cortex:${active ? 1 : 0}:${err ? 1 : 0}:${active ? animF % 3 : 0}`, () => buildCortexDeskVolume(active, err, animF % 3), wp.wx, wp.wy, 0, 0, eid, true);
    }

    for (const desk of layout.subDesks) {
      const bot = snapshot.bots.find((b) => b.id === desk.botId);
      const active = Boolean(bot && !bot.exited && (bot.phase === 'thinking' || bot.phase === 'streaming' || bot.phase === 'tooling'));
      const wp = this.layoutToWorld(desk.x + desk.w / 2, desk.y + desk.h / 2);
      const eid = this.registerEntity({ selection: { kind: 'bot', id: desk.botId } });
      stampVoxel(`subdesk:${active ? 1 : 0}:${active ? animF % 2 : 0}`, () => buildSubDeskVolume(active, animF % 2), wp.wx, wp.wy, 0, 0, eid, true);
    }

    for (const shelf of layout.bookshelves) {
      const wp = this.layoutToWorld(shelf.x + shelf.w / 2, shelf.y + shelf.h / 2);
      const active = shelf.sector.activeCount > 0;
      const heatBand = shelf.sector.heat > 0.5 ? 1 : 0;
      const eid = this.registerEntity({ selection: { kind: 'station', id: `sector:${shelf.sector.key}` } });
      stampVoxel(`shelf:${heatBand}:${active ? 1 : 0}`, () => buildBookshelfVolume(shelf.sector.heat, active), wp.wx, wp.wy, 0, -Math.PI / 2, eid, true);
    }

    for (const st of layout.stations) {
      const p = st.portal;
      const active = p.activeCount > 0;
      const wp = this.layoutToWorld(st.x + st.w / 2, st.y + st.h / 2);
      const eid = this.registerEntity({ selection: { kind: 'station', id: p.id } });
      if (p.kind === 'shell') {
        stampVoxel(`forge:${active ? 1 : 0}:${animF % 2}`, () => buildShellForgeVolume(active, animF % 2), wp.wx, wp.wy, 0, 0.35, eid, true);
      } else if (p.kind === 'web') {
        stampVoxel(`web:${active ? 1 : 0}`, () => buildWebPerchVolume(active), wp.wx, wp.wy, 0, Math.PI / 2, eid, true);
      } else if (p.kind === 'deliverable') {
        const open = snapshot.kpis.deliverables > 0 || p.callCount > 0;
        stampVoxel(`chest:${open ? 1 : 0}`, () => buildDeliveryChestVolume(open), wp.wx, wp.wy, 0, Math.PI / 2, eid, true);
      } else {
        stampVoxel(`mcp:${active ? 1 : 0}:${active ? animF % 3 : 0}`, () => buildMcpPortalVolume(active, animF % 3), wp.wx, wp.wy, 0, Math.PI / 2, eid, true);
      }
    }

    {
      const sg = layout.securityGate;
      const wp = this.layoutToWorld(sg.x + sg.w / 2, sg.y + sg.h / 2);
      const pend = snapshot.approvalGate.pending;
      const eid = this.registerEntity({ selection: { kind: 'gate' } });
      stampVoxel(`gate:${pend ? 1 : 0}:${pend ? animF % 2 : 0}`, () => buildSecurityGateVolume(pend, animF % 2), wp.wx, wp.wy, 0, 0, eid, true);
    }
    {
      const cp = layout.compactorPress;
      const wp = this.layoutToWorld(cp.x + cp.w / 2, cp.y + cp.h / 2);
      const pBucket = Math.round(snapshot.compaction.contextPressure * 8);
      const act = snapshot.compaction.active;
      const eid = this.registerEntity({ selection: { kind: 'compaction' } });
      stampVoxel(`compactor:${pBucket}:${act ? 1 : 0}:${act ? animF % 2 : 0}`, () => buildCompactorVolume(pBucket / 8, act, animF % 2), wp.wx, wp.wy, 0, 0, eid, true);
    }

    for (const ball of this.paperBalls) {
      const wp = this.layoutToWorld(ball.x, ball.y);
      stampVoxel('prop:paperBall', () => buildPropVolume('paperBall'), wp.wx, wp.wy, ball.sucking ? 9 : 0, 0, 3, false);
    }

    for (const actor of this.actors.values()) {
      if (actor.exitStage === 'gone') continue;
      const wp = this.layoutToWorld(actor.x, actor.y);
      const fps = actor.pose === 'walk' || actor.pose === 'work' ? 7 : 2.4;
      const frame = Math.floor(actor.animTime * fps) % 4;
      const eid = this.registerEntity({ selection: { kind: 'bot', id: actor.id } });
      stampVoxel(`char:${actor.roleIndex}:${actor.pose}:${frame}`, () => buildCharacterVolume(actor.roleIndex, actor.pose, frame), wp.wx, wp.wy, 0, actor.yaw, eid, true);
      if (actor.carryProp) {
        const pKind = actor.carryProp === 'warrant' ? 'warrant' : actor.carryProp === 'coffeeCup' ? 'coffeeCup' : 'scroll';
        stampVoxel(`prop:${pKind}`, () => buildPropVolume(pKind), wp.wx, wp.wy, 44, actor.yaw, eid, false);
      }
    }

    snapshot.activeFlights.forEach((flight, idx) => {
      const actor = this.actors.get(flight.agentId);
      const dest = resolvePixelStationPoint(layout, flight);
      const fromW = actor ? this.layoutToWorld(actor.x, actor.y) : { wx: 0, wy: 0 };
      const toW = this.layoutToWorld(dest.stationX, dest.stationY);
      const rawT = (this.elapsedSec * 1.05 + idx * 0.27) % 2;
      const t = rawT <= 1 ? rawT : 2 - rawT;
      const wx = fromW.wx + (toW.wx - fromW.wx) * t;
      const wy = fromW.wy + (toW.wy - fromW.wy) * t;
      const wz = 34 + Math.sin(t * Math.PI) * 24;
      const col = flight.category === 'shell' ? pal.cyan : flight.category === 'mcp' || flight.category === 'web' ? pal.purple : pal.green;
      stampVoxel(`drone:${col}`, () => buildPropVolume('drone', col), wx, wy, wz, this.elapsedSec * 5, 4, false);
    });

    for (const pkt of this.flyingPackets) {
      const t = Math.min(1, pkt.progress);
      const wx = pkt.fromWx + (pkt.toWx - pkt.fromWx) * t;
      const wy = pkt.fromWy + (pkt.toWy - pkt.fromWy) * t;
      const wz = 28 + Math.sin(t * Math.PI) * 38;
      stampVoxel('prop:scroll', () => buildPropVolume('scroll'), wx, wy, wz, t * 6, 4, false);
    }

    const selectedEntityId = this.selection
      ? this.entities.findIndex((e) => e.selection && JSON.stringify(e.selection) === JSON.stringify(this.selection))
      : -1;
    this.fbLo.applyDepthOutlineAndCrease(
      hexToAbgr(pal.outline),
      6.8,
      this.hoveredEntityId,
      selectedEntityId,
      hexToAbgr(pal.gold),
      hexToAbgr(pal.cyan),
      this.staticBoundsLo,
    );
    this.vCtxLo.putImageData(this.fbLo.imageData, 0, 0);
  }

  /**
   * True 1080p (`1920×1080`, `rs = 2`) Miniature 3D Figurine Renderer with Static Scene Pre-Bake
   * and Disjoint Dirty-Rect Partial Updates (~3-4ms Pure CPU!).
   */
  private render1080pFrame(
    pal: PixelGuildPalette,
    layout: PixelRoomLayout,
    snapshot: FactorySnapshot,
    lights: readonly PointLight3D[],
    forgeActive: boolean,
    animF: number,
  ): void {
    const rs = 2 as const;
    const projectPt = (wx: number, wy: number, wz: number) => this.worldToVirtual(wx, wy, wz, rs);
    const shadowStrength = this.theme === 'dark' ? 0.7 : 0.76;
    const outlineAbgr = hexToAbgr(pal.outline);
    const hoverAbgr = hexToAbgr(pal.gold);
    const selectAbgr = hexToAbgr(pal.cyan);
    const creaseThr = 11.5;

    const coffeeBrewing = this.coffeeBrewTimer > 0;
    const hasRunningJobs = snapshot.jobs.some((j) => j.status === 'running');
    const jobSig = snapshot.jobs.slice(0, 4).map((j) => j.status[0]).join('');
    const cortexActive = snapshot.isRunning || (this.livePulse?.velocity ?? 0) > 10;
    const cortexErr = snapshot.bots[0]?.phase === 'error';
    const gatePending = snapshot.approvalGate.pending;
    const compactorBucket = Math.round(snapshot.compaction.contextPressure * 8);
    const compactorActive = snapshot.compaction.active;
    const doorOpen = this.doorOpenTimer > 0;
    const treadmillRunning = this.treadmillRunTimer > 0;
    const barbellPumping = this.barbellPumpTimer > 0;
    const hoopSwishing = this.hoopSwishTimer > 0;

    const questSig = snapshot.questItems.slice(0, 4).map((q) => `${q.status[0]}${q.title.length}`).join(',');
    const shelvesSig = layout.bookshelves
      .map((s) => `${s.sector.key}:${s.sector.heat > 0.5 ? 1 : 0}:${s.sector.activeCount > 0 ? 1 : 0}`)
      .join('|');
    const subDeskActiveFlags = layout.subDesks.map((desk) => {
      const bot = snapshot.bots.find((b) => b.id === desk.botId);
      return Boolean(bot && !bot.exited && (bot.phase === 'thinking' || bot.phase === 'streaming' || bot.phase === 'tooling'));
    });
    const subDeskSig = layout.subDesks.map((d, i) => `${d.botId}:${subDeskActiveFlags[i] ? 1 : 0}`).join('|');
    const stationsSig = layout.stations
      .map((st) => {
        const p = st.portal;
        if (p.kind === 'shell') return 'S';
        if (p.kind === 'deliverable') return `D${snapshot.kpis.deliverables > 0 || p.callCount > 0 ? 1 : 0}`;
        return `${p.kind[0]}${p.activeCount > 0 ? 1 : 0}`;
      })
      .join(',');

    const staticKey = [
      Math.round(this.camYaw * 600),
      Math.round(this.camPitch * 600),
      this.theme,
      questSig,
      doorOpen ? 1 : 0,
      snapshot.isRunning ? 1 : 0,
      forgeActive ? 1 : 0,
      coffeeBrewing ? 1 : 0,
      hasRunningJobs ? 1 : 0,
      jobSig,
      cortexActive ? 1 : 0,
      cortexErr ? 1 : 0,
      gatePending ? 1 : 0,
      compactorBucket,
      compactorActive ? 1 : 0,
      treadmillRunning ? 1 : 0,
      barbellPumping ? 1 : 0,
      hoopSwishing ? 1 : 0,
      shelvesSig,
      subDeskSig,
      stationsSig,
    ].join('#');

    // ---- ONE-TIME STATIC SCENE PRE-BAKE ----
    if (staticKey !== this.staticSceneKeyHi) {
      this.staticSceneKeyHi = staticKey;
      this.staticEntitiesHi = new Array(10).fill({});
      this.staticEntityRectsHi.clear();

      const regStatic = (rec: EntityRecord): number => {
        const id = this.staticEntitiesHi.length;
        this.staticEntitiesHi.push(rec);
        return id;
      };

      const questBoardEntityId = regStatic({ selection: { kind: 'station', id: 'station:quest' } });
      const lampEntityId = regStatic({ ambient: { kind: 'lamp' } });

      const arch = this.renderArchitectureInto(
        this.staticFbHi,
        rs,
        pal,
        snapshot,
        lights,
        questBoardEntityId,
        lampEntityId,
      );
      this.staticBoundsHi = arch.bounds;
      if (arch.questBoardRect) this.staticEntityRectsHi.set(questBoardEntityId, arch.questBoardRect);
      if (arch.lampRect) this.staticEntityRectsHi.set(lampEntityId, arch.lampRect);

      const staticProps: {
        stamp: VoxelSpriteStamp;
        wx: number;
        wy: number;
        vx: number;
        vy: number;
        depth: number;
        objYaw: number;
        entityId: number;
      }[] = [];

      const queueStaticProp = (
        volKey: string,
        buildVol: () => VoxelVolume,
        wx: number,
        wy: number,
        objYaw: number,
        rec: EntityRecord,
      ) => {
        const eid = regStatic(rec);
        const stamp = this.stamps.getStamp(volKey, buildVol, this.camYaw, objYaw, this.camPitch, this.theme, rs);
        const proj = this.worldToVirtual(wx, wy, 0, rs);
        const rect = this.computeItemBounds(stamp, wx, wy, 0, proj.vx, proj.vy, false, rs);
        if (rect) this.staticEntityRectsHi.set(eid, rect);
        staticProps.push({ stamp, wx, wy, vx: proj.vx, vy: proj.vy, depth: proj.depth, objYaw, entityId: eid });
      };

      // Stationary Silicon Valley Gym Equipment & Glass Basketball Hoop
      if (!treadmillRunning) {
        const tm = layout.gymZone.treadmill;
        const wp = this.layoutToWorld(tm.x + tm.w / 2, tm.y + tm.h / 2);
        queueStaticProp('gym:treadmill:0:0', () => buildTreadmillVolume(false, 0), wp.wx, wp.wy, -0.32, {
          ambient: { kind: 'treadmill', wx: wp.wx, wy: wp.wy },
        });
      }
      if (!barbellPumping) {
        const br = layout.gymZone.barbellRack;
        const wp = this.layoutToWorld(br.x + br.w / 2, br.y + br.h / 2);
        queueStaticProp('gym:barbell:0:0', () => buildBarbellRackVolume(false, 0), wp.wx, wp.wy, 0, {
          ambient: { kind: 'barbell', wx: wp.wx, wy: wp.wy },
        });
      }
      {
        const db = layout.gymZone.dumbbellRack;
        const wp = this.layoutToWorld(db.x + db.w / 2, db.y + db.h / 2);
        queueStaticProp('gym:dumbbells', () => buildDumbbellRackVolume(), wp.wx, wp.wy, 0.2, {
          ambient: { kind: 'barbell', wx: wp.wx, wy: wp.wy },
        });
      }
      if (!hoopSwishing) {
        queueStaticProp('court:hoop:0', () => buildBasketballHoopVolume(false), HOOP_BASE_WX, HOOP_RIM_WY, Math.PI / 2, {
          ambient: { kind: 'basketball', wx: HOOP_BASE_WX, wy: HOOP_RIM_WY },
        });
      }

      // West Wing Code Repo Credenzas
      for (const shelf of layout.bookshelves) {
        const wp = this.layoutToWorld(shelf.x + shelf.w / 2, shelf.y + shelf.h / 2);
        const active = shelf.sector.activeCount > 0;
        const heatBand = shelf.sector.heat > 0.5 ? 1 : 0;
        queueStaticProp(
          `shelf:${heatBand}:${active ? 1 : 0}`,
          () => buildBookshelfVolume(shelf.sector.heat, active),
          wp.wx,
          wp.wy,
          -Math.PI / 2,
          { selection: { kind: 'station', id: `sector:${shelf.sector.key}` } },
        );
      }

      // Stationary East Wing Tech Stations
      for (const st of layout.stations) {
        const p = st.portal;
        if (p.kind === 'shell') continue;
        const wp = this.layoutToWorld(st.x + st.w / 2, st.y + st.h / 2);
        if (p.kind === 'web') {
          const active = p.activeCount > 0;
          queueStaticProp(`web:${active ? 1 : 0}`, () => buildWebPerchVolume(active), wp.wx, wp.wy, Math.PI / 2, {
            selection: { kind: 'station', id: p.id },
          });
        } else if (p.kind === 'deliverable') {
          const open = snapshot.kpis.deliverables > 0 || p.callCount > 0;
          queueStaticProp(`chest:${open ? 1 : 0}`, () => buildDeliveryChestVolume(open), wp.wx, wp.wy, Math.PI / 2, {
            selection: { kind: 'station', id: p.id },
          });
        } else if (p.activeCount === 0) {
          queueStaticProp('mcp:0:0', () => buildMcpPortalVolume(false, 0), wp.wx, wp.wy, Math.PI / 2, {
            selection: { kind: 'station', id: p.id },
          });
        }
      }

      if (!coffeeBrewing) {
        const cm = layout.coffeeMachine;
        const wp = this.layoutToWorld(cm.x + cm.w / 2, cm.y + cm.h / 2);
        queueStaticProp('coffee:0:0', () => buildCoffeeBarVolume(false, 0), wp.wx, wp.wy, 0, {
          ambient: { kind: 'coffee', wx: wp.wx, wy: wp.wy },
        });
      }
      if (!hasRunningJobs) {
        const sr = layout.serverRack;
        const wp = this.layoutToWorld(sr.x + sr.w / 2, sr.y + sr.h / 2);
        queueStaticProp(`rack:${jobSig}:0`, () => buildServerRackVolume(snapshot.jobs, 0), wp.wx, wp.wy, 0, {
          selection: { kind: 'station', id: 'station:job' },
        });
      }
      if (!cortexActive) {
        const cd = layout.cortexDesk;
        const wp = this.layoutToWorld(cd.x + cd.w / 2, cd.y + cd.h / 2);
        queueStaticProp(`cortex:0:${cortexErr ? 1 : 0}:0`, () => buildCortexDeskVolume(false, cortexErr, 0), wp.wx, wp.wy, 0, {
          selection: { kind: 'bot', id: 'main' },
        });
      }
      layout.subDesks.forEach((desk, idx) => {
        if (subDeskActiveFlags[idx]) return;
        const wp = this.layoutToWorld(desk.x + desk.w / 2, desk.y + desk.h / 2);
        queueStaticProp('subdesk:0:0', () => buildSubDeskVolume(false, 0), wp.wx, wp.wy, 0, {
          selection: { kind: 'bot', id: desk.botId },
        });
      });
      if (!gatePending) {
        const sg = layout.securityGate;
        const wp = this.layoutToWorld(sg.x + sg.w / 2, sg.y + sg.h / 2);
        queueStaticProp('gate:0:0', () => buildSecurityGateVolume(false, 0), wp.wx, wp.wy, 0, {
          selection: { kind: 'gate' },
        });
      }
      if (!compactorActive) {
        const cp = layout.compactorPress;
        const wp = this.layoutToWorld(cp.x + cp.w / 2, cp.y + cp.h / 2);
        queueStaticProp(`compactor:${compactorBucket}:0:0`, () => buildCompactorVolume(compactorBucket / 8, false, 0), wp.wx, wp.wy, 0, {
          selection: { kind: 'compaction' },
        });
      }

      for (const sp of staticProps) {
        this.staticFbHi.stampDirectionalShadow(sp.stamp, sp.wx, sp.wy, sp.objYaw, projectPt, SHADOW_DIR_X, SHADOW_DIR_Y, shadowStrength);
      }
      for (const sp of staticProps) {
        this.staticFbHi.blitStamp(sp.stamp, sp.vx, sp.vy, sp.depth, sp.entityId);
      }

      this.fbHi.copyFrom(this.staticFbHi);
      this.fbHi.applyDepthOutlineAndCrease(
        outlineAbgr,
        creaseThr,
        -1,
        -1,
        hoverAbgr,
        selectAbgr,
        this.staticBoundsHi,
      );
      this.vCtxHi.putImageData(this.fbHi.imageData, 0, 0);
      this.prevDirtyRectsHi = [];
      this.prevHoveredEntityIdHi = -1;
      this.prevSelectedEntityIdHi = -1;
    }

    // ---- PER-FRAME TRUE 1080p DIRTY-RECT DYNAMIC PASS ----
    this.entities = this.staticEntitiesHi.slice();
    const dynamicItems: DynamicRenderItem[] = [];

    const queueDynamic = (
      volKey: string,
      buildVol: () => VoxelVolume,
      wx: number,
      wy: number,
      wz: number,
      objYaw: number,
      entityId: number,
      castShadow = true,
    ) => {
      const stamp = this.stamps.getStamp(volKey, buildVol, this.camYaw, objYaw, this.camPitch, this.theme, rs);
      const proj = this.worldToVirtual(wx, wy, wz, rs);
      const bounds = this.computeItemBounds(stamp, wx, wy, wz, proj.vx, proj.vy, castShadow, rs);
      if (!bounds) return;
      dynamicItems.push({
        stamp,
        wx,
        wy,
        wz,
        vx: proj.vx,
        vy: proj.vy,
        depth: proj.depth,
        objYaw,
        entityId,
        castShadow,
        bounds,
      });
    };

    // Active Gym / Hoop animations & Interactive 3D Basketball
    if (treadmillRunning) {
      const tm = layout.gymZone.treadmill;
      const wp = this.layoutToWorld(tm.x + tm.w / 2, tm.y + tm.h / 2);
      const eid = this.registerEntity({ ambient: { kind: 'treadmill', wx: wp.wx, wy: wp.wy } });
      queueDynamic(`gym:treadmill:1:${animF % 3}`, () => buildTreadmillVolume(true, animF % 3), wp.wx, wp.wy, 0, -0.32, eid, true);
    }
    if (barbellPumping) {
      const br = layout.gymZone.barbellRack;
      const wp = this.layoutToWorld(br.x + br.w / 2, br.y + br.h / 2);
      const eid = this.registerEntity({ ambient: { kind: 'barbell', wx: wp.wx, wy: wp.wy } });
      queueDynamic(`gym:barbell:1:${animF % 2}`, () => buildBarbellRackVolume(true, animF % 2), wp.wx, wp.wy, 0, 0, eid, true);
    }
    if (hoopSwishing) {
      const eid = this.registerEntity({ ambient: { kind: 'basketball', wx: HOOP_BASE_WX, wy: HOOP_RIM_WY } });
      queueDynamic('court:hoop:1', () => buildBasketballHoopVolume(true), HOOP_BASE_WX, HOOP_RIM_WY, 0, Math.PI / 2, eid, true);
    }
    {
      const bp = this.getBasketballPosition(layout);
      const eid = this.registerEntity({ ambient: { kind: 'basketball', wx: bp.wx, wy: bp.wy } });
      queueDynamic('court:ball', () => buildBasketballVolume(), bp.wx, bp.wy, bp.wz, bp.spin, eid, bp.wz <= 2);
    }

    // Perforated Monstera `.vox` Figurines
    layout.plants.forEach((pl, idx) => {
      const wp = this.layoutToWorld(pl.x + 11, pl.y + 18);
      const wiggle = this.monsteraWiggleTimers[idx] > 0;
      const swayF = wiggle ? Math.floor(this.elapsedSec * 14) % 2 : Math.floor(this.elapsedSec * 1.1 + idx) % 2;
      const eid = this.registerEntity({ ambient: { kind: 'monstera', idx, wx: wp.wx, wy: wp.wy } });
      queueDynamic(
        `vox:monstera:${swayF}`,
        () => buildMonsteraVolume(swayF),
        wp.wx,
        wp.wy,
        0,
        idx * 1.4 + (wiggle ? Math.sin(this.elapsedSec * 22) * 0.25 : 0),
        eid,
        true,
      );
    });

    // Glossy Ceramic Lucky Cat `.vox` Figurine (招财猫)
    {
      const cat = layout.guildCat;
      const wp = this.layoutToWorld(cat.x + cat.w / 2, cat.y + cat.h / 2);
      const waveFast = this.luckyCatWaveTimer > 0;
      const waveUp = waveFast ? Math.floor(this.elapsedSec * 8) % 2 === 0 : Math.floor(this.elapsedSec * 1.4) % 4 === 0;
      const eid = this.registerEntity({ ambient: { kind: 'lucky_cat', wx: wp.wx, wy: wp.wy } });
      queueDynamic(`vox:luckycat:${waveUp ? 1 : 0}`, () => buildLuckyCatVolume(waveUp), wp.wx + 6, wp.wy + 4, 0, -0.35, eid, true);
    }

    // Office Ginger Cat Figurine
    {
      const cm = layout.coffeeMachine;
      const wp = this.layoutToWorld(cm.x + cm.w + 26, cm.y + 18);
      const happy = this.catHappyTimer > 0;
      const cf = Math.floor(this.elapsedSec * (happy ? 7 : 1.8)) % 2;
      const eid = this.registerEntity({ ambient: { kind: 'cat', wx: wp.wx, wy: wp.wy } });
      queueDynamic(`cat:${happy ? 1 : 0}:${cf}`, () => buildGuildCatVolume(happy, cf), wp.wx, wp.wy, 0, -0.25, eid, true);
    }

    // Custom Drag-and-Drop `.vox` Showcase Prop
    if (this.customVox) {
      const cv = this.customVox;
      const spin = cv.spinTimer > 0 ? this.elapsedSec * 3.5 : 0;
      const eid = this.registerEntity({ ambient: { kind: 'custom_vox', wx: -10, wy: 46 } });
      queueDynamic(`customvox:${cv.rev}`, () => cv.vol, -10, 46, 0, spin, eid, true);
    }

    // Actively Animating Tech Stations
    for (const st of layout.stations) {
      const p = st.portal;
      const wp = this.layoutToWorld(st.x + st.w / 2, st.y + st.h / 2);
      if (p.kind === 'shell') {
        const active = p.activeCount > 0;
        const eid = this.registerEntity({ selection: { kind: 'station', id: p.id } });
        queueDynamic(`forge:${active ? 1 : 0}:${animF % 2}`, () => buildShellForgeVolume(active, animF % 2), wp.wx, wp.wy, 0, 0.35, eid, true);
      } else if (p.kind !== 'web' && p.kind !== 'deliverable' && p.activeCount > 0) {
        const eid = this.registerEntity({ selection: { kind: 'station', id: p.id } });
        queueDynamic(`mcp:1:${animF % 3}`, () => buildMcpPortalVolume(true, animF % 3), wp.wx, wp.wy, 0, Math.PI / 2, eid, true);
      }
    }

    if (coffeeBrewing) {
      const cm = layout.coffeeMachine;
      const wp = this.layoutToWorld(cm.x + cm.w / 2, cm.y + cm.h / 2);
      const eid = this.registerEntity({ ambient: { kind: 'coffee', wx: wp.wx, wy: wp.wy } });
      queueDynamic(`coffee:1:${animF % 2}`, () => buildCoffeeBarVolume(true, animF % 2), wp.wx, wp.wy, 0, 0, eid, true);
    }
    if (hasRunningJobs) {
      const sr = layout.serverRack;
      const wp = this.layoutToWorld(sr.x + sr.w / 2, sr.y + sr.h / 2);
      const eid = this.registerEntity({ selection: { kind: 'station', id: 'station:job' } });
      queueDynamic(`rack:${jobSig}:${animF % 2}`, () => buildServerRackVolume(snapshot.jobs, animF % 2), wp.wx, wp.wy, 0, 0, eid, true);
    }
    if (cortexActive) {
      const cd = layout.cortexDesk;
      const wp = this.layoutToWorld(cd.x + cd.w / 2, cd.y + cd.h / 2);
      const eid = this.registerEntity({ selection: { kind: 'bot', id: 'main' } });
      queueDynamic(`cortex:1:${cortexErr ? 1 : 0}:${animF % 3}`, () => buildCortexDeskVolume(true, cortexErr, animF % 3), wp.wx, wp.wy, 0, 0, eid, true);
    }
    layout.subDesks.forEach((desk, idx) => {
      if (!subDeskActiveFlags[idx]) return;
      const wp = this.layoutToWorld(desk.x + desk.w / 2, desk.y + desk.h / 2);
      const eid = this.registerEntity({ selection: { kind: 'bot', id: desk.botId } });
      queueDynamic(`subdesk:1:${animF % 2}`, () => buildSubDeskVolume(true, animF % 2), wp.wx, wp.wy, 0, 0, eid, true);
    });
    if (gatePending) {
      const sg = layout.securityGate;
      const wp = this.layoutToWorld(sg.x + sg.w / 2, sg.y + sg.h / 2);
      const eid = this.registerEntity({ selection: { kind: 'gate' } });
      queueDynamic(`gate:1:${animF % 2}`, () => buildSecurityGateVolume(true, animF % 2), wp.wx, wp.wy, 0, 0, eid, true);
    }
    if (compactorActive) {
      const cp = layout.compactorPress;
      const wp = this.layoutToWorld(cp.x + cp.w / 2, cp.y + cp.h / 2);
      const eid = this.registerEntity({ selection: { kind: 'compaction' } });
      queueDynamic(`compactor:${compactorBucket}:1:${animF % 2}`, () => buildCompactorVolume(compactorBucket / 8, true, animF % 2), wp.wx, wp.wy, 0, 0, eid, true);
    }

    for (const ball of this.paperBalls) {
      const wp = this.layoutToWorld(ball.x, ball.y);
      queueDynamic('prop:paperBall', () => buildPropVolume('paperBall'), wp.wx, wp.wy, ball.sucking ? 9 : 0, 0, 3, false);
    }

    // Articulated Silicon Valley Engineer Figurines
    for (const actor of this.actors.values()) {
      if (actor.exitStage === 'gone') continue;
      const wp = this.layoutToWorld(actor.x, actor.y);
      const fps = actor.pose === 'walk' || actor.pose === 'work' ? 7 : 2.4;
      const frame = Math.floor(actor.animTime * fps) % 4;
      const eid = this.registerEntity({ selection: { kind: 'bot', id: actor.id } });
      queueDynamic(
        `char:${actor.roleIndex}:${actor.pose}:${frame}`,
        () => buildCharacterVolume(actor.roleIndex, actor.pose, frame),
        wp.wx,
        wp.wy,
        0,
        actor.yaw,
        eid,
        true,
      );
      if (actor.carryProp) {
        const pKind = actor.carryProp === 'warrant' ? 'warrant' : actor.carryProp === 'coffeeCup' ? 'coffeeCup' : 'scroll';
        queueDynamic(`prop:${pKind}`, () => buildPropVolume(pKind), wp.wx, wp.wy, 44, actor.yaw, eid, false);
      }
    }

    snapshot.activeFlights.forEach((flight, idx) => {
      const actor = this.actors.get(flight.agentId);
      const dest = resolvePixelStationPoint(layout, flight);
      const fromW = actor ? this.layoutToWorld(actor.x, actor.y) : { wx: 0, wy: 0 };
      const toW = this.layoutToWorld(dest.stationX, dest.stationY);
      const rawT = (this.elapsedSec * 1.05 + idx * 0.27) % 2;
      const t = rawT <= 1 ? rawT : 2 - rawT;
      const wx = fromW.wx + (toW.wx - fromW.wx) * t;
      const wy = fromW.wy + (toW.wy - fromW.wy) * t;
      const wz = 34 + Math.sin(t * Math.PI) * 24;
      const col = flight.category === 'shell' ? pal.cyan : flight.category === 'mcp' || flight.category === 'web' ? pal.purple : pal.green;
      queueDynamic(`drone:${col}`, () => buildPropVolume('drone', col), wx, wy, wz, this.elapsedSec * 5, 4, false);
    });

    for (const pkt of this.flyingPackets) {
      const t = Math.min(1, pkt.progress);
      const wx = pkt.fromWx + (pkt.toWx - pkt.fromWx) * t;
      const wy = pkt.fromWy + (pkt.toWy - pkt.fromWy) * t;
      const wz = 28 + Math.sin(t * Math.PI) * 38;
      queueDynamic('prop:scroll', () => buildPropVolume('scroll'), wx, wy, wz, t * 6, 4, false);
    }

    const selectedEntityId = this.selection
      ? this.entities.findIndex((e) => e.selection && JSON.stringify(e.selection) === JSON.stringify(this.selection))
      : -1;

    const currDynamicRects = dynamicItems.map((it) => it.bounds);
    const highlightRects: PixelBounds[] = [];
    if (this.hoveredEntityId !== this.prevHoveredEntityIdHi) {
      const prevR = this.staticEntityRectsHi.get(this.prevHoveredEntityIdHi);
      if (prevR) highlightRects.push(prevR);
      const nextR = this.staticEntityRectsHi.get(this.hoveredEntityId);
      if (nextR) highlightRects.push(nextR);
    }
    if (selectedEntityId !== this.prevSelectedEntityIdHi) {
      const prevR = this.staticEntityRectsHi.get(this.prevSelectedEntityIdHi);
      if (prevR) highlightRects.push(prevR);
      const nextR = this.staticEntityRectsHi.get(selectedEntityId);
      if (nextR) highlightRects.push(nextR);
    }

    const allDirtyRects = mergeDirtyRects(
      [...this.prevDirtyRectsHi, ...currDynamicRects, ...highlightRects],
      4,
    );

    for (let i = 0; i < allDirtyRects.length; i += 1) {
      this.fbHi.copyRectFrom(this.staticFbHi, allDirtyRects[i]);
    }
    for (let i = 0; i < dynamicItems.length; i += 1) {
      const it = dynamicItems[i];
      if (it.castShadow && it.wz <= 2) {
        this.fbHi.stampDirectionalShadow(it.stamp, it.wx, it.wy, it.objYaw, projectPt, SHADOW_DIR_X, SHADOW_DIR_Y, shadowStrength);
      }
    }
    for (let i = 0; i < dynamicItems.length; i += 1) {
      const it = dynamicItems[i];
      this.fbHi.blitStamp(it.stamp, it.vx, it.vy, it.depth, it.entityId);
    }
    for (let i = 0; i < allDirtyRects.length; i += 1) {
      const r = allDirtyRects[i];
      this.fbHi.applyDepthOutlineAndCreaseInRect(
        outlineAbgr,
        creaseThr,
        this.hoveredEntityId,
        selectedEntityId,
        hoverAbgr,
        selectAbgr,
        r,
      );
      this.vCtxHi.putImageData(this.fbHi.imageData, 0, 0, r.minX, r.minY, r.maxX - r.minX + 1, r.maxY - r.minY + 1);
    }

    this.prevDirtyRectsHi = currDynamicRects;
    this.prevHoveredEntityIdHi = this.hoveredEntityId;
    this.prevSelectedEntityIdHi = selectedEntityId;
  }

  private render(): void {
    if (this.width <= 0 || this.height <= 0) return;
    const ctx = this.ctx;
    const pal = this.palette;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = pal.voidBg;
    ctx.fillRect(0, 0, this.width, this.height);

    if (!this.snapshot || !this.layout) {
      ctx.restore();
      return;
    }

    const layout = this.layout;
    const snapshot = this.snapshot;
    const animF = Math.floor(this.elapsedSec * 5);
    const { lights, forgeActive } = this.buildPointLights(layout, snapshot);

    const rs = this.activeResScale;
    if (rs === 2) {
      this.render1080pFrame(pal, layout, snapshot, lights, forgeActive, animF);
    } else {
      this.render540pFrame(pal, layout, snapshot, lights, forgeActive, animF);
    }

    const shakePx = this.shakeTrauma * this.shakeTrauma * 5;
    const shakeX = shakePx > 0.2 ? (Math.random() - 0.5) * 2 * shakePx : 0;
    const shakeY = shakePx > 0.2 ? (Math.random() - 0.5) * 2 * shakePx : 0;

    const srcCanvas = rs === 2 ? this.vCanvasHi : this.vCanvasLo;
    const srcW = rs === 2 ? V_WIDTH_HI : V_WIDTH_LO;
    const srcH = rs === 2 ? V_HEIGHT_HI : V_HEIGHT_LO;

    const drawW = Math.round(V_WIDTH_LO * this.camZoom * this.dpr) / this.dpr;
    const drawH = Math.round(V_HEIGHT_LO * this.camZoom * this.dpr) / this.dpr;
    const drawX = Math.round((this.width * 0.5 - drawW * 0.5 + this.panX + shakeX) * this.dpr) / this.dpr;
    const drawY = Math.round((this.height * 0.5 - drawH * 0.5 + this.panY + shakeY) * this.dpr) / this.dpr;

    const physDrawW = drawW * this.dpr;
    const useSsaaDownscale = rs === 2 && physDrawW < srcW * 0.98;

    ctx.save();
    ctx.imageSmoothingEnabled = useSsaaDownscale;
    if (useSsaaDownscale) {
      ctx.imageSmoothingQuality = 'high';
    }
    ctx.drawImage(srcCanvas, 0, 0, srcW, srcH, drawX, drawY, drawW, drawH);
    ctx.restore();

    for (const pt of this.particles) {
      const vp = this.worldToVirtual(pt.wx, pt.wy, pt.wz, rs);
      const sp = this.virtualToScreen(vp.vx, vp.vy, rs);
      const alpha = Math.max(0, pt.life / pt.maxLife);
      const sz = Math.max(2, Math.round(pt.size * this.camZoom * 0.72));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      const px = Math.round(sp.x);
      const py = Math.round(sp.y);
      if (pt.kind === 'heart') {
        const u = Math.max(1, Math.round(this.camZoom * 0.9));
        ctx.fillRect(px - 3 * u, py - u, 3 * u, 2 * u);
        ctx.fillRect(px + u, py - u, 3 * u, 2 * u);
        ctx.fillRect(px - 2 * u, py + u, 5 * u, 2 * u);
        ctx.fillRect(px - u, py + 3 * u, 3 * u, u);
        ctx.fillRect(px, py + 4 * u, u, u);
      } else {
        ctx.fillRect(px, py, sz, sz);
      }
      ctx.restore();
    }

    const vig = ctx.createRadialGradient(
      this.width / 2,
      this.height / 2,
      Math.min(this.width, this.height) * 0.36,
      this.width / 2,
      this.height / 2,
      Math.max(this.width, this.height) * 0.78,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, this.theme === 'dark' ? 'rgba(4,6,12,0.42)' : 'rgba(30,22,16,0.12)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, this.width, this.height);

    this.renderCrispOverlays(ctx, pal, layout, snapshot, rs);
    ctx.restore();
  }

  private renderCrispOverlays(
    ctx: CanvasRenderingContext2D,
    pal: PixelGuildPalette,
    layout: PixelRoomLayout,
    snapshot: FactorySnapshot,
    rs: 1 | 2,
  ): void {
    const uiFont = '"PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei UI", system-ui, -apple-system, sans-serif';

    const drawGlassSign = (wx: number, wy: number, wz: number, text: string, accent?: string, active = false) => {
      const vp = this.worldToVirtual(wx, wy, wz, rs);
      const s = this.virtualToScreen(vp.vx, vp.vy, rs);
      ctx.save();
      ctx.font = `600 10.5px ${uiFont}`;
      const tw = ctx.measureText(text).width + 14;
      const x = Math.round(s.x - tw / 2);
      const y = Math.round(s.y - 8);
      const h = 17;
      ctx.fillStyle = this.theme === 'dark' ? 'rgba(10, 12, 20, 0.84)' : 'rgba(22, 26, 36, 0.82)';
      ctx.beginPath();
      ctx.roundRect(x, y, tw, h, 4);
      ctx.fill();
      ctx.strokeStyle = active && accent ? accent : 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
      if (accent) {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(x + 6, y + h / 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, Math.round(s.x) + (accent ? 3 : 0), y + h / 2 + 0.5);
      ctx.restore();
    };

    for (const shelf of layout.bookshelves) {
      const wp = this.layoutToWorld(shelf.x + shelf.w / 2, shelf.y + shelf.h / 2);
      const isHot = shelf.sector.activeCount > 0;
      const label =
        isHot && shelf.sector.recentFiles[0]
          ? shelf.sector.recentFiles[0].slice(0, 14)
          : friendlySectorLabel(shelf.sector.key, shelf.sector.label);
      drawGlassSign(wp.wx, wp.wy, 58, label, isHot ? pal.gold : pal.green, isHot);
    }

    for (const st of layout.stations) {
      const wp = this.layoutToWorld(st.x + st.w / 2, st.y + st.h / 2);
      const label =
        st.portal.kind === 'shell'
          ? '算力终端'
          : st.portal.kind === 'web'
            ? '全网检索'
            : st.portal.kind === 'deliverable'
              ? '发布展台'
              : `API · ${st.portal.label.slice(0, 6)}`;
      drawGlassSign(wp.wx, wp.wy, 54, label, st.portal.activeCount > 0 ? pal.cyan : pal.purple, st.portal.activeCount > 0);
    }

    const runningJobs = snapshot.jobs.filter((j) => j.status === 'running').length;
    if (runningJobs > 0) {
      const sr = layout.serverRack;
      const wp = this.layoutToWorld(sr.x + sr.w / 2, sr.y + sr.h / 2);
      drawGlassSign(wp.wx, wp.wy, 56, `后台集群 ${runningJobs}`, pal.cyan, true);
    }

    {
      const sg = layout.securityGate;
      const wp = this.layoutToWorld(sg.x + sg.w / 2, sg.y + sg.h / 2);
      drawGlassSign(
        wp.wx,
        wp.wy,
        44,
        snapshot.approvalGate.pending ? '门禁待审' : '安全门禁',
        snapshot.approvalGate.pending ? pal.red : pal.green,
        snapshot.approvalGate.pending,
      );
    }
    {
      const cp = layout.compactorPress;
      const wp = this.layoutToWorld(cp.x + cp.w / 2, cp.y + cp.h / 2);
      const pct = Math.round(snapshot.compaction.contextPressure * 100);
      drawGlassSign(wp.wx, wp.wy, 48, `记忆压缩 ${pct}%`, pct > 75 ? pal.red : pal.purple, snapshot.compaction.active);
    }

    // Subtle Silicon Valley Studio Amenity Zone Badges (unobstructed positioning!)
    drawGlassSign(-216, 56, 44, '极客健身区', pal.cyan, this.treadmillRunTimer > 0 || this.barbellPumpTimer > 0);
    drawGlassSign(HOOP_BASE_WX - 4, HOOP_RIM_WY, 68, '半场篮球场', pal.orange, this.hoopSwishTimer > 0 || Boolean(this.basketballShot));

    for (const actor of this.actors.values()) {
      if (actor.exitStage === 'gone') continue;
      const wp = this.layoutToWorld(actor.x, actor.y);
      const footVp = this.worldToVirtual(wp.wx, wp.wy, -3, rs);
      const s = this.virtualToScreen(footVp.vx, footVp.vy, rs);

      ctx.save();
      ctx.font = `600 10.5px ${uiFont}`;
      const name = actor.label.slice(0, 12);
      const nw = ctx.measureText(name).width + 12;
      ctx.fillStyle = 'rgba(10, 12, 20, 0.86)';
      ctx.beginPath();
      ctx.roundRect(Math.round(s.x - nw / 2), Math.round(s.y + 3), nw, 16, 4);
      ctx.fill();
      ctx.strokeStyle = actor.isMain ? 'rgba(56, 189, 248, 0.56)' : 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = actor.isMain ? pal.cyan : '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name, Math.round(s.x), Math.round(s.y + 11.5));
      ctx.restore();

      if (actor.speechText) {
        const headVp = this.worldToVirtual(wp.wx, wp.wy, actor.carryProp ? 64 : 54, rs);
        const bs = this.virtualToScreen(headVp.vx, headVp.vy, rs);
        ctx.save();
        ctx.font = `600 11px ${uiFont}`;
        const bw = ctx.measureText(actor.speechText).width + 16;
        const bx = Math.round(bs.x - bw / 2);
        const by = Math.round(bs.y - 16);
        ctx.fillStyle = 'rgba(252, 253, 255, 0.96)';
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, 20, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(24, 30, 46, 0.72)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = 'rgba(252, 253, 255, 0.96)';
        ctx.beginPath();
        ctx.moveTo(bs.x - 4, by + 19);
        ctx.lineTo(bs.x + 4, by + 19);
        ctx.lineTo(bs.x, by + 24);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(actor.speechText, Math.round(bs.x), by + 10.5);
        ctx.restore();
      }
    }

    for (const tag of this.tags) {
      const vp = this.worldToVirtual(tag.wx, tag.wy, tag.wz, rs);
      const ps = this.virtualToScreen(vp.vx, vp.vy, rs);
      ctx.save();
      ctx.globalAlpha = Math.min(1, (tag.life / tag.maxLife) * 1.4);
      ctx.font = `700 11.5px ${uiFont}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0,0,0,0.78)';
      ctx.fillText(tag.text, Math.round(ps.x) + 1, Math.round(ps.y) + 1);
      ctx.fillStyle = tag.color;
      ctx.fillText(tag.text, Math.round(ps.x), Math.round(ps.y));
      ctx.restore();
    }

    if (this.stampBanner) {
      const ratio = Math.min(1, (this.stampBanner.life / this.stampBanner.maxLife) * 1.5);
      ctx.save();
      ctx.translate(this.width / 2, this.height * 0.42);
      ctx.rotate(-0.08);
      ctx.globalAlpha = ratio;
      const col = this.stampBanner.allowed ? pal.green : pal.red;
      const label = this.stampBanner.allowed ? '✓ 安全门禁已放行' : '✕ 安全门禁已拦截';
      ctx.font = `700 16px ${uiFont}`;
      const tw = ctx.measureText(label).width + 32;
      ctx.fillStyle = 'rgba(12, 14, 22, 0.92)';
      ctx.beginPath();
      ctx.roundRect(-tw / 2, -20, tw, 40, 10);
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 1);
      ctx.restore();
    }

    if (this.questClearBanner) {
      const ratio = Math.min(1, (this.questClearBanner.life / this.questClearBanner.maxLife) * 1.6);
      ctx.save();
      ctx.translate(this.width / 2, this.height * 0.22);
      ctx.globalAlpha = ratio;
      ctx.font = `700 14px ${uiFont}`;
      const txt = this.questClearBanner.text;
      const tw = ctx.measureText(txt).width + 30;
      ctx.fillStyle = 'rgba(12, 14, 22, 0.9)';
      ctx.beginPath();
      ctx.roundRect(-tw / 2, -17, tw, 34, 999);
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = pal.cyan;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, 0, 0.5);
      ctx.restore();
    }
  }
}
