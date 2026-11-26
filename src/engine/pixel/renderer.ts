import type { FoundryAudio } from '../audio.ts';
import type {
  AmbientInteractionKind,
  FactorySnapshot,
  InspectorSelection,
  LiveStreamPulse,
} from '../../shared/types.ts';
import { getPixelGuildPalette, ROLE_COSTUMES, type PixelGuildPalette } from './palette.ts';
import { PixelSpriteAtlas } from './sprites.ts';
import {
  computePixelRoomLayout,
  homePointForBot,
  resolvePixelStationPoint,
  updateActorBehavior,
  type FloorPaperBall,
  type FlyingPigeon,
  type PixelActor,
  type PixelRoomLayout,
} from './world.ts';

interface PixelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'pixel' | 'heart' | 'zzz' | 'steam';
}

interface FloatingTag {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface PixelFlyingPacket {
  id: string;
  kind: 'team' | 'summary' | 'handoff';
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number;
}

interface HitBox {
  selection?: InspectorSelection;
  ambient?:
    | { kind: 'coffee'; x: number; y: number }
    | { kind: 'cat'; x: number; y: number }
    | { kind: 'lamp'; x: number; y: number };
  x: number;
  y: number;
  w: number;
  h: number;
}

const SECTOR_CN_NAMES: Record<string, string> = {
  'src/auth': '认证书架',
  'src/session': '会话书架',
  'src/crypto': '加密书架',
  'src/host': '宿主书架',
  'src/client': '前端书架',
  'src/shared': '核心书架',
  'src/engine': '引擎书架',
  'src/ui': '界面书架',
  'tests/auth': '测试书架',
  tests: '测试书架',
  'src/api': '接口书架',
  scripts: '脚本书架',
  workspace: '代码书架',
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

export interface PixelGuildEngineOptions {
  theme: 'dark' | 'light';
  audio?: FoundryAudio;
  onSelect?: (selection: InspectorSelection | null) => void;
  onAmbientInteract?: (kind: AmbientInteractionKind) => void;
}

export class PixelGuildEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly vCanvas: HTMLCanvasElement;
  private readonly vCtx: CanvasRenderingContext2D;
  private readonly atlas = new PixelSpriteAtlas();
  private readonly audio?: FoundryAudio;
  private readonly onSelect?: (selection: InspectorSelection | null) => void;
  private readonly onAmbientInteract?: (kind: AmbientInteractionKind) => void;

  private theme: 'dark' | 'light';
  private palette: PixelGuildPalette;

  private snapshot: FactorySnapshot | null = null;
  private layout: PixelRoomLayout | null = null;
  private livePulse: LiveStreamPulse | null = null;
  private selection: InspectorSelection | null = null;
  private hoveredHit: HitBox | null = null;

  private readonly actors = new Map<string, PixelActor>();
  private readonly paperBalls: FloorPaperBall[] = [];
  private readonly pigeons: FlyingPigeon[] = [];
  private readonly particles: PixelParticle[] = [];
  private readonly tags: FloatingTag[] = [];
  private readonly flyingPackets: PixelFlyingPacket[] = [];
  private readonly seenPacketIds = new Set<string>();
  private readonly seenFlightIds = new Set<string>();
  private hitBoxes: HitBox[] = [];

  private stampBanner: { allowed: boolean; life: number; maxLife: number } | null = null;
  private questClearBanner: { text: string; life: number; maxLife: number } | null = null;
  private doorOpenTimer = 0;
  private coffeeBrewTimer = 0;
  private catHappyTimer = 0;
  private shakeTrauma = 0;

  private width = 0;
  private height = 0;
  private dpr = 1;

  private camX = 320;
  private camY = 204;
  private camZoom = 2;
  private targetCamX = 320;
  private targetCamY = 204;
  private targetCamZoom = 2;
  private userPanned = false;

  private dragging = false;
  private dragMoved = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragCamStartX = 0;
  private dragCamStartY = 0;

  private rafId = 0;
  private lastFrameMs = 0;
  private elapsedSec = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement, options: PixelGuildEngineOptions) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas context unavailable');
    this.ctx = ctx;

    this.vCanvas = document.createElement('canvas');
    this.vCanvas.width = 640;
    this.vCanvas.height = 408;
    const vCtx = this.vCanvas.getContext('2d');
    if (!vCtx) throw new Error('Virtual pixel canvas unavailable');
    this.vCtx = vCtx;

    this.theme = options.theme;
    this.audio = options.audio;
    this.onSelect = options.onSelect;
    this.onAmbientInteract = options.onAmbientInteract;
    this.palette = getPixelGuildPalette(this.theme);

    this.bindEvents();
    this.measure();
    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  setTheme(theme: 'dark' | 'light'): void {
    this.theme = theme;
    this.palette = getPixelGuildPalette(theme);
  }

  setSelection(selection: InspectorSelection | null): void {
    this.selection = selection;
  }

  setLivePulse(pulse: LiveStreamPulse | null): void {
    this.livePulse = pulse;
  }

  fitToBounds(immediate = false): void {
    if (!this.layout || this.width <= 0 || this.height <= 0) return;
    const zx = (this.width * 0.96) / this.layout.width;
    const zy = (this.height * 0.94) / this.layout.height;
    const rawZoom = Math.max(0.7, Math.min(3.5, Math.min(zx, zy)));
    const zoom = rawZoom >= 1.9 ? Math.round(rawZoom * 2) / 2 : rawZoom;
    const cx = this.layout.width / 2;
    const cy = this.layout.height / 2;
    this.targetCamX = cx;
    this.targetCamY = cy;
    this.targetCamZoom = zoom;
    this.userPanned = false;
    if (immediate) {
      this.camX = cx;
      this.camY = cy;
      this.camZoom = zoom;
    }
  }

  setSnapshot(next: FactorySnapshot): void {
    const prev = this.snapshot;
    const sessionSwitched = Boolean(prev && prev.sessionId !== next.sessionId);
    this.snapshot = next;
    const nextLayout = computePixelRoomLayout(next);
    const hadLayout = Boolean(this.layout);
    this.layout = nextLayout;

    if (!hadLayout) {
      this.syncVirtualSize();
      this.fitToBounds(true);
    } else if (!this.userPanned) {
      this.fitToBounds(false);
    }

    if (sessionSwitched) {
      this.actors.clear();
      this.seenFlightIds.clear();
      this.seenPacketIds.clear();
      this.flyingPackets.length = 0;
      this.pigeons.length = 0;
      this.paperBalls.length = 0;
      this.tags.length = 0;
    }

    // Reconcile living PixelActors strictly with real DSH bots
    const botIds = new Set(next.bots.map((b) => b.id));
    for (const id of this.actors.keys()) {
      if (!botIds.has(id)) this.actors.delete(id);
    }

    next.bots.forEach((bot, idx) => {
      const existing = this.actors.get(bot.id);
      if (!existing) {
        const home = homePointForBot(nextLayout, bot);
        const roleIndex = bot.isMain ? 0 : ((bot.colorIndex - 1) % (ROLE_COSTUMES.length - 1)) + 1;
        // Real newly spawned subagent physically enters through the south wooden Guild Door!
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
          speechText: spawnAtDoor ? '前来报道!' : undefined,
          speechTimer: spawnAtDoor ? 2.0 : 0,
          idleActivity: 'desk',
          idleTimer: 2.5 + Math.random() * 2.5,
          idleGoalX: home.x,
          idleGoalY: home.y,
          caffeineTimer: 0,
          exitStage: bot.exited ? 'gone' : undefined,
        });

        if (spawnAtDoor) {
          this.doorOpenTimer = Math.max(this.doorOpenTimer, 2.2);
          this.audio?.playSubagentSpawn();
          this.spawnPixelBurst(startX, startY - 10, this.palette.cyan, 10);
          this.addTag(startX, startY - 22, `${bot.label} 入驻`, this.palette.cyan);
        }
      } else {
        existing.label = bot.label;
      }
    });

    // Reconcile floor paper balls based on real context occupancy
    this.reconcilePaperBalls(nextLayout, next.compaction.contextPressure, next.compaction.active);

    if (!prev || sessionSwitched) {
      for (const p of next.packets) this.seenPacketIds.add(p.id);
      for (const f of next.activeFlights) this.seenFlightIds.add(f.callId);
      return;
    }

    // New Turn starts from idle -> Guild awakens!
    if (!prev.isRunning && next.isRunning) {
      const mainActor = this.actors.get('main');
      if (mainActor) {
        mainActor.speechText = '收到新委托!';
        mainActor.speechTimer = 1.8;
        this.spawnPixelBurst(mainActor.x, mainActor.y - 24, this.palette.gold, 8);
      }
    }

    // Diff new live tool flights (strictly bound to `callId`)
    for (const f of next.activeFlights) {
      if (!this.seenFlightIds.has(f.callId)) {
        this.seenFlightIds.add(f.callId);
        this.audio?.playToolCall(this.seenFlightIds.size);
        const dest = resolvePixelStationPoint(nextLayout, f);
        if (f.category === 'web') {
          this.pigeons.push({
            id: f.callId,
            x: dest.stationX,
            y: dest.stationY - 6,
            progress: 0,
            returning: false,
          });
        }
      }
    }

    // Real tool settlement (`tool/result`) -> authentic spark or error smoke!
    const nextActiveSet = new Set(next.activeFlights.map((f) => f.callId));
    for (const oldF of prev.activeFlights) {
      if (!nextActiveSet.has(oldF.callId)) {
        const done = next.recentFlights.find((r) => r.callId === oldF.callId);
        const ok = done?.ok !== false;
        const dest = resolvePixelStationPoint(nextLayout, oldF);
        this.audio?.playToolResult(ok);
        if (ok) {
          this.spawnPixelBurst(dest.stationX, dest.stationY - 8, this.palette.green, 8);
          const shortName = basenameOf(oldF.filePath) ?? oldF.toolName.slice(0, 12);
          this.addTag(dest.stationX, dest.stationY - 18, `✓ ${shortName}`, this.palette.green);
        } else {
          this.spawnPixelBurst(dest.stationX, dest.stationY - 8, this.palette.red, 10);
          this.addTag(dest.stationX, dest.stationY - 18, `✕ ${oldF.toolName.slice(0, 10)}`, this.palette.red);
        }
      }
    }

    // Real Approval Gate events
    if (!prev.approvalGate.pending && next.approvalGate.pending) {
      this.audio?.playApprovalAlert();
      this.shakeTrauma = Math.max(this.shakeTrauma, 0.35);
      this.addTag(
        nextLayout.securityGate.x + nextLayout.securityGate.w / 2,
        nextLayout.securityGate.y - 14,
        '等待对话审批',
        this.palette.red,
      );
    } else if (prev.approvalGate.pending && !next.approvalGate.pending && next.approvalGate.decidedOutcome) {
      const allowed = next.approvalGate.decidedOutcome === 'allowed-once';
      this.audio?.playStamp(allowed);
      this.shakeTrauma = Math.max(this.shakeTrauma, 0.55);
      this.stampBanner = { allowed, life: 1.65, maxLife: 1.65 };
      this.spawnPixelBurst(
        nextLayout.securityGate.x + nextLayout.securityGate.w / 2,
        nextLayout.securityGate.y,
        allowed ? this.palette.green : this.palette.red,
        16,
      );
    }

    // Real Compaction Press events
    if (
      (!prev.compaction.active && next.compaction.active) ||
      next.compaction.compactionCount > prev.compaction.compactionCount
    ) {
      this.audio?.playCompaction();
      this.shakeTrauma = Math.max(this.shakeTrauma, 0.5);
      for (const b of this.paperBalls) b.sucking = true;
      this.addTag(
        nextLayout.compactorPress.x + nextLayout.compactorPress.w / 2,
        nextLayout.compactorPress.y - 14,
        '上下文压实中',
        this.palette.purple,
      );
    }

    // Real Turn Completed / Deliverables celebration
    if (
      next.kpis.deliverables > prev.kpis.deliverables ||
      (prev.lastEventType !== 'turn/end' && next.lastEventType === 'turn/end' && next.kpis.errors === prev.kpis.errors)
    ) {
      this.audio?.playTurnComplete();
      this.questClearBanner = { text: '★ 本轮委托已达成 ★', life: 2.3, maxLife: 2.3 };
      this.spawnPixelBurst(nextLayout.cortexDesk.seatX, nextLayout.cortexDesk.y, this.palette.gold, 22);
    }

    // Real Inter-Agent Packets (Team messages & Subagent handoffs)
    for (const pkt of next.packets) {
      if (!this.seenPacketIds.has(pkt.id)) {
        this.seenPacketIds.add(pkt.id);
        let fromX = nextLayout.cortexDesk.seatX;
        let fromY = nextLayout.cortexDesk.seatY - 12;
        let toX = nextLayout.cortexDesk.seatX;
        let toY = nextLayout.cortexDesk.seatY - 12;

        if (pkt.kind === 'summary') {
          fromX = nextLayout.compactorPress.x + nextLayout.compactorPress.w / 2;
          fromY = nextLayout.compactorPress.y;
          toX = nextLayout.cortexDesk.x + nextLayout.cortexDesk.w / 2;
          toY = nextLayout.cortexDesk.y + 8;
        } else {
          const fa = this.actors.get(pkt.fromId);
          const ta = this.actors.get(pkt.toId);
          if (fa) {
            fromX = fa.x;
            fromY = fa.y - 12;
          }
          if (ta) {
            toX = ta.x;
            toY = ta.y - 12;
            ta.speechText = pkt.kind === 'handoff' ? '收到成果卷轴' : '收到协作传书';
            ta.speechTimer = 1.8;
          }
        }

        this.flyingPackets.push({
          id: pkt.id,
          kind: pkt.kind,
          fromX,
          fromY,
          toX,
          toY,
          progress: 0,
        });
      }
    }
  }

  /** Light ambient interaction: brew a warm cup of coffee for visual charm (zero task mutation). */
  private triggerAmbientCoffee(x: number, y: number): void {
    this.audio?.playCoffeeBoost();
    this.coffeeBrewTimer = 2.6;
    this.addTag(x, y - 12, '手冲咖啡飘香 ☕', this.palette.gold);
    for (let i = 0; i < 6; i += 1) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y - 4,
        vx: (Math.random() - 0.5) * 8,
        vy: -14 - Math.random() * 12,
        life: 0.9 + Math.random() * 0.4,
        maxLife: 1.3,
        size: 2,
        color: this.palette.white,
        kind: 'steam',
      });
    }
    for (const actor of this.actors.values()) {
      if (actor.exitStage !== 'gone') actor.caffeineTimer = 4.0;
    }
    this.onAmbientInteract?.('brew_coffee');
  }

  /** Light ambient interaction: pet the sleeping orange guild cat (zero task mutation). */
  private triggerAmbientPetCat(x: number, y: number): void {
    this.catHappyTimer = 2.6;
    this.audio?.playCatPurr();
    this.addTag(x, y - 14, '喵呜~ ♪', this.palette.pink);
    for (let i = 0; i < 4; i += 1) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y - 8,
        vx: (Math.random() - 0.5) * 14,
        vy: -16 - Math.random() * 12,
        life: 1.0,
        maxLife: 1.0,
        size: 3,
        color: this.palette.pink,
        kind: 'heart',
      });
    }
    this.onAmbientInteract?.('pet_cat');
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.unbindEvents();
  }

  private syncVirtualSize(): void {
    if (!this.layout) return;
    this.vCanvas.width = this.layout.width;
    this.vCanvas.height = this.layout.height;
    this.vCtx.imageSmoothingEnabled = false;
  }

  private reconcilePaperBalls(layout: PixelRoomLayout, pressure: number, compacting: boolean): void {
    const desired = compacting ? Math.max(8, this.paperBalls.length) : Math.floor(Math.max(0, pressure - 0.2) * 20);
    while (this.paperBalls.length < desired && this.paperBalls.length < 18) {
      const id = this.paperBalls.length + 1;
      const angle = id * 2.39996;
      const rad = 28 + (id % 5) * 14;
      const hx = Math.max(66, Math.min(layout.width - 66, layout.width / 2 + Math.cos(angle) * rad));
      const hy = Math.max(layout.wallHeight + 36, Math.min(layout.height - 56, layout.height / 2 + Math.sin(angle) * (rad * 0.65)));
      this.paperBalls.push({
        id,
        x: hx,
        y: hy,
        homeX: hx,
        homeY: hy,
        sucking: compacting,
        suckProgress: 0,
      });
    }
    if (!compacting && this.paperBalls.length > desired) {
      this.paperBalls.splice(desired);
    }
    if (compacting) {
      for (const b of this.paperBalls) b.sucking = true;
    }
  }

  private spawnPixelBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const spd = 20 + Math.random() * 44;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 14,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.75,
        size: 2 + Math.floor(Math.random() * 2),
        color,
        kind: 'pixel',
      });
    }
  }

  private addTag(x: number, y: number, text: string, color: string): void {
    this.tags.push({
      x,
      y,
      text: text.slice(0, 20),
      color,
      life: 1.5,
      maxLife: 1.5,
    });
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
      if (this.layout && !this.userPanned) {
        this.fitToBounds(true);
      }
    }
  }

  private screenToVirtual(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.width / 2) / this.camZoom + this.camX,
      y: (sy - this.height / 2) / this.camZoom + this.camY,
    };
  }

  private virtualToScreen(vx: number, vy: number): { x: number; y: number } {
    return {
      x: (vx - this.camX) * this.camZoom + this.width / 2,
      y: (vy - this.camY) * this.camZoom + this.height / 2,
    };
  }

  private findHit(vx: number, vy: number): HitBox | null {
    for (let i = this.hitBoxes.length - 1; i >= 0; i -= 1) {
      const b = this.hitBoxes[i];
      if (vx >= b.x && vx <= b.x + b.w && vy >= b.y && vy <= b.y + b.h) {
        return b;
      }
    }
    return null;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.audio?.unlock();
    this.dragging = true;
    this.dragMoved = false;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.dragCamStartX = this.targetCamX;
    this.dragCamStartY = this.targetCamY;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.dragging) {
      const dx = e.clientX - this.dragStartX;
      const dy = e.clientY - this.dragStartY;
      if (Math.hypot(dx, dy) > 4) {
        this.dragMoved = true;
        this.userPanned = true;
      }
      this.targetCamX = this.dragCamStartX - dx / this.camZoom;
      this.targetCamY = this.dragCamStartY - dy / this.camZoom;
      this.camX = this.targetCamX;
      this.camY = this.targetCamY;
      return;
    }
    const v = this.screenToVirtual(e.clientX, e.clientY);
    this.hoveredHit = this.findHit(v.x, v.y);
    this.canvas.style.cursor = this.hoveredHit ? 'pointer' : 'grab';
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.dragging) return;
    this.dragging = false;
    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (!this.dragMoved) {
      const v = this.screenToVirtual(e.clientX, e.clientY);
      const hit = this.findHit(v.x, v.y);
      if (hit?.ambient?.kind === 'coffee') {
        this.triggerAmbientCoffee(hit.ambient.x, hit.ambient.y);
        return;
      }
      if (hit?.ambient?.kind === 'cat') {
        this.triggerAmbientPetCat(hit.ambient.x, hit.ambient.y);
        return;
      }
      if (hit?.ambient?.kind === 'lamp') {
        this.onAmbientInteract?.('toggle_lamp');
        return;
      }
      const sel = hit?.selection ?? null;
      this.selection = sel;
      this.onSelect?.(sel);
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.userPanned = true;
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const nextZoom = Math.max(0.85, Math.min(4.2, this.targetCamZoom * factor));
    const before = this.screenToVirtual(e.clientX, e.clientY);
    this.targetCamZoom = nextZoom;
    this.camZoom = nextZoom;
    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    this.targetCamX = before.x - (sx - this.width / 2) / nextZoom;
    this.targetCamY = before.y - (sy - this.height / 2) / nextZoom;
    this.camX = this.targetCamX;
    this.camY = this.targetCamY;
  };

  private handleDblClick = (): void => {
    this.fitToBounds(false);
  };

  private bindEvents(): void {
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.measure());
      this.resizeObserver.observe(this.canvas);
    }
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    this.canvas.addEventListener('dblclick', this.handleDblClick);
  }

  private unbindEvents(): void {
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    this.canvas.removeEventListener('dblclick', this.handleDblClick);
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
    const camLerp = 1 - Math.exp(-8 * dt);
    this.camX += (this.targetCamX - this.camX) * camLerp;
    this.camY += (this.targetCamY - this.camY) * camLerp;
    this.camZoom += (this.targetCamZoom - this.camZoom) * camLerp;

    if (this.shakeTrauma > 0) this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.0);
    if (this.doorOpenTimer > 0) this.doorOpenTimer = Math.max(0, this.doorOpenTimer - dt);
    if (this.coffeeBrewTimer > 0) this.coffeeBrewTimer = Math.max(0, this.coffeeBrewTimer - dt);
    if (this.catHappyTimer > 0) this.catHappyTimer = Math.max(0, this.catHappyTimer - dt);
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
          this.doorOpenTimer = Math.max(this.doorOpenTimer, 2.2);
        }
        if (actor.exitStage === 'gone') continue;

        if (actor.pose === 'work' && (bot.phase === 'streaming' || (this.livePulse?.velocity ?? 0) > 20)) {
          if (Math.random() < dt * 2.6) this.audio?.playTypingTick();
        }
        if (actor.pose === 'sleep' && Math.random() < dt * 1.1) {
          this.particles.push({
            x: actor.x + 6,
            y: actor.y - 18,
            vx: 4,
            vy: -12,
            life: 1.2,
            maxLife: 1.2,
            size: 2,
            color: this.palette.cyan,
            kind: 'zzz',
          });
        }
        if (bot.activeTools.some((t) => t.category === 'shell') && Math.random() < dt * 8) {
          const forge = this.layout.stations.find((s) => s.portal.kind === 'shell');
          if (forge) {
            this.particles.push({
              x: forge.x + 28,
              y: forge.y + 14,
              vx: (Math.random() - 0.5) * 34,
              vy: -18 - Math.random() * 22,
              life: 0.45,
              maxLife: 0.45,
              size: 2,
              color: Math.random() > 0.4 ? this.palette.gold : this.palette.orange,
              kind: 'pixel',
            });
          }
        }
      }

      // Paper balls vacuum vortex into Compactor Press
      const pressX = this.layout.compactorPress.x + this.layout.compactorPress.w / 2;
      const pressY = this.layout.compactorPress.y + 8;
      for (let i = this.paperBalls.length - 1; i >= 0; i -= 1) {
        const ball = this.paperBalls[i];
        if (ball.sucking) {
          ball.suckProgress += dt * 1.3;
          const t = Math.min(1, ball.suckProgress);
          const swirl = (1 - t) * 18;
          ball.x = ball.homeX + (pressX - ball.homeX) * t + Math.cos(t * 10 + ball.id) * swirl;
          ball.y = ball.homeY + (pressY - ball.homeY) * t + Math.sin(t * 10 + ball.id) * swirl;
          if (t >= 1) {
            this.spawnPixelBurst(pressX, pressY, this.palette.purple, 3);
            this.paperBalls.splice(i, 1);
          }
        }
      }

      for (let i = this.pigeons.length - 1; i >= 0; i -= 1) {
        const pig = this.pigeons[i];
        pig.progress += dt * 0.9;
        if (pig.progress >= 2) this.pigeons.splice(i, 1);
      }
    }

    for (let i = this.flyingPackets.length - 1; i >= 0; i -= 1) {
      const pkt = this.flyingPackets[i];
      pkt.progress += dt * 1.35;
      if (pkt.progress >= 1) {
        this.spawnPixelBurst(pkt.toX, pkt.toY, this.palette.gold, 8);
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
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'pixel') p.vy += 65 * dt;
    }

    for (let i = this.tags.length - 1; i >= 0; i -= 1) {
      const tag = this.tags[i];
      tag.life -= dt;
      tag.y -= 12 * dt;
      if (tag.life <= 0) this.tags.splice(i, 1);
    }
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

    this.hitBoxes = [];
    this.renderVirtualPixelWorld(this.vCtx, pal, this.layout, this.snapshot);

    const shakePx = this.shakeTrauma * this.shakeTrauma * 5;
    const shakeX = shakePx > 0.2 ? (Math.random() - 0.5) * 2 * shakePx : 0;
    const shakeY = shakePx > 0.2 ? (Math.random() - 0.5) * 2 * shakePx : 0;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const drawX = Math.round(this.width / 2 - this.camX * this.camZoom + shakeX);
    const drawY = Math.round(this.height / 2 - this.camY * this.camZoom + shakeY);
    const drawW = Math.round(this.layout.width * this.camZoom);
    const drawH = Math.round(this.layout.height * this.camZoom);

    // Subtle elevated outer drop shadow & timber frame
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fillRect(drawX - 6, drawY - 4, drawW + 12, drawH + 14);
    ctx.fillStyle = pal.outline;
    ctx.fillRect(drawX - 3, drawY - 3, drawW + 6, drawH + 6);
    ctx.drawImage(this.vCanvas, 0, 0, this.layout.width, this.layout.height, drawX, drawY, drawW, drawH);
    ctx.restore();

    // Soft cinematic edge vignette so floating HUD capsules read effortlessly
    const vig = ctx.createRadialGradient(
      this.width / 2,
      this.height / 2,
      Math.min(this.width, this.height) * 0.36,
      this.width / 2,
      this.height / 2,
      Math.max(this.width, this.height) * 0.78,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, this.theme === 'dark' ? 'rgba(4,6,12,0.44)' : 'rgba(30,22,16,0.14)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, this.width, this.height);

    this.renderCrispOverlays(ctx, pal, this.layout, this.snapshot);

    ctx.restore();
  }

  private renderVirtualPixelWorld(
    v: CanvasRenderingContext2D,
    pal: PixelGuildPalette,
    layout: PixelRoomLayout,
    snapshot: FactorySnapshot,
  ): void {
    v.imageSmoothingEnabled = false;
    const w = layout.width;
    const h = layout.height;
    const wh = layout.wallHeight;

    // 1. Textured Wooden Plank Floor
    v.fillStyle = pal.floorA;
    v.fillRect(0, wh, w, h - wh);
    const plankH = 10;
    for (let y = wh; y < h; y += plankH) {
      const row = Math.floor((y - wh) / plankH);
      const offset = (row % 3) * 16;
      for (let x = -offset; x < w; x += 48) {
        const hash = (row * 17 + Math.floor((x + offset) / 48) * 31) % 5;
        v.fillStyle = hash === 0 ? pal.floorC : hash % 2 === 0 ? pal.floorA : pal.floorB;
        v.fillRect(x, y, 48, plankH);
        v.fillStyle = pal.floorGrain;
        v.fillRect(x + 8, y + 3, 18, 1);
        v.fillRect(x + 28, y + 6, 12, 1);
        if (hash === 2) v.fillRect(x + 22, y + 4, 2, 2);
        v.fillStyle = pal.floorGroove;
        v.fillRect(x, y, 1, plankH);
      }
      v.fillStyle = pal.floorGroove;
      v.fillRect(0, y + plankH - 1, w, 1);
    }

    // North Wall AO shadow band
    v.fillStyle = pal.aoRgba;
    v.fillRect(0, wh, w, 8);
    v.fillStyle = 'rgba(0,0,0,0.12)';
    v.fillRect(0, wh + 8, w, 4);

    // 2. Architectural North Wall
    v.fillStyle = pal.wallTop;
    v.fillRect(0, 0, w, 8);
    v.fillStyle = pal.wallFace;
    v.fillRect(0, 8, w, wh - 24);
    v.fillStyle = pal.wallShade;
    v.fillRect(0, 8, w, 4);
    for (let bx = 12; bx < w; bx += 76) {
      v.fillStyle = pal.wallBeam;
      v.fillRect(bx, 8, 6, wh - 16);
      v.fillStyle = pal.woodHighlight;
      v.fillRect(bx + 1, 8, 1, wh - 16);
    }
    v.fillStyle = pal.wallTrim;
    v.fillRect(0, wh - 16, w, 3);
    v.fillStyle = pal.baseboard;
    v.fillRect(0, wh - 13, w, 12);
    for (let wx = 6; wx < w; wx += 16) {
      v.fillStyle = pal.woodDark;
      v.fillRect(wx, wh - 11, 1, 9);
    }
    v.fillStyle = pal.outline;
    v.fillRect(0, wh - 1, w, 1);

    // Side & bottom timber walls
    v.fillStyle = pal.wallTop;
    v.fillRect(0, 0, 5, h);
    v.fillRect(w - 5, 0, 5, h);
    v.fillRect(0, h - 5, w, 5);

    // 3. Windows & Sunbeams
    const winFrame = Math.floor(this.elapsedSec * 1.6);
    for (const win of layout.windows) {
      v.fillStyle = pal.outline;
      v.fillRect(win.x - 2, win.y - 2, win.w + 4, win.h + 4);
      v.fillStyle = pal.woodMid;
      v.fillRect(win.x - 1, win.y - 1, win.w + 2, win.h + 2);
      const halfH = Math.floor(win.h / 2);
      v.fillStyle = pal.windowSkyTop;
      v.fillRect(win.x + 2, win.y + 2, win.w - 4, halfH);
      v.fillStyle = pal.windowSkyBot;
      v.fillRect(win.x + 2, win.y + 2 + halfH, win.w - 4, win.h - 4 - halfH);

      if (this.theme === 'dark') {
        v.fillStyle = pal.gold;
        v.fillRect(win.x + 8, win.y + 6, 5, 5);
        v.fillStyle = pal.windowSkyTop;
        v.fillRect(win.x + 10, win.y + 6, 4, 4);
        v.fillStyle = winFrame % 2 === 0 ? pal.white : pal.cyan;
        v.fillRect(win.x + 24, win.y + 7, 2, 2);
        v.fillRect(win.x + 42, win.y + 9, 1, 1);
        v.fillRect(win.x + 34, win.y + 5, 1, 1);
        v.fillStyle = '#0f172a';
        v.fillRect(win.x + 4, win.y + win.h - 13, 10, 11);
        v.fillRect(win.x + 16, win.y + win.h - 17, 12, 15);
        v.fillRect(win.x + 30, win.y + win.h - 11, 10, 9);
        v.fillRect(win.x + 42, win.y + win.h - 14, 10, 12);
        v.fillStyle = pal.gold;
        v.fillRect(win.x + 7, win.y + win.h - 10, 2, 2);
        v.fillRect(win.x + 19, win.y + win.h - 14, 2, 2);
        v.fillRect(win.x + 23, win.y + win.h - 10, 2, 2);
        v.fillRect(win.x + 45, win.y + win.h - 11, 2, 2);
      } else {
        const drift = Math.floor(this.elapsedSec * 4) % 24;
        const c1x = win.x + 4 + (drift % 18);
        v.fillStyle = pal.white;
        v.fillRect(c1x, win.y + 8, 12, 4);
        v.fillRect(c1x + 2, win.y + 6, 8, 2);
        v.fillRect(win.x + 28, win.y + 13, 14, 4);
        v.fillRect(win.x + 31, win.y + 11, 8, 2);
      }

      v.fillStyle = pal.woodDark;
      v.fillRect(win.x + Math.floor(win.w / 2) - 1, win.y + 2, 2, win.h - 4);
      v.fillRect(win.x + 2, win.y + Math.floor(win.h / 2) - 1, win.w - 4, 2);
      v.fillStyle = pal.woodHighlight;
      v.fillRect(win.x - 3, win.y + win.h, win.w + 6, 3);

      v.fillStyle = pal.windowGlow;
      v.beginPath();
      v.moveTo(win.x + 2, wh);
      v.lineTo(win.x + win.w - 2, wh);
      v.lineTo(win.x + win.w + 22, wh + 46);
      v.lineTo(win.x + 20, wh + 46);
      v.closePath();
      v.fill();
    }

    // 4. Live Quest Blackboard (1:1 synced to real `todo/write` & `team/task` items!)
    const cb = layout.chalkboard;
    v.fillStyle = pal.outline;
    v.fillRect(cb.x - 1, cb.y - 1, cb.w + 2, cb.h + 2);
    v.fillStyle = pal.woodMid;
    v.fillRect(cb.x, cb.y, cb.w, cb.h);
    v.fillStyle = '#183029';
    v.fillRect(cb.x + 3, cb.y + 3, cb.w - 6, cb.h - 6);

    const quests = snapshot.questItems.slice(0, 5);
    if (quests.length > 0) {
      quests.forEach((q, idx) => {
        const rowY = cb.y + 6 + idx * 5;
        // Status chalk dot / check
        v.fillStyle =
          q.status === 'completed'
            ? pal.green
            : q.status === 'in_progress'
              ? Math.floor(this.elapsedSec * 4) % 2 === 0
                ? pal.gold
                : pal.orange
              : 'rgba(255,255,255,0.45)';
        v.fillRect(cb.x + 7, rowY, 3, 3);
        // Chalk line width proportional to real task title length
        const lineW = Math.min(62, Math.max(16, q.title.length * 4));
        v.fillStyle = q.status === 'completed' ? 'rgba(134, 239, 172, 0.55)' : 'rgba(241, 245, 249, 0.78)';
        v.fillRect(cb.x + 13, rowY + 1, lineW, 1);
      });
      // Right-side vertical progress meter on chalkboard
      const doneRatio = snapshot.todoProgress ? snapshot.todoProgress.done / Math.max(1, snapshot.todoProgress.total) : 0;
      const barH = 22;
      const filled = Math.round(barH * doneRatio);
      v.fillStyle = '#0e1f1a';
      v.fillRect(cb.x + cb.w - 14, cb.y + 6, 6, barH);
      v.fillStyle = pal.green;
      v.fillRect(cb.x + cb.w - 13, cb.y + 6 + (barH - filled), 4, filled);
    } else {
      // Quiet architectural blueprint chalk sketch when no active todos
      v.fillStyle = 'rgba(255,255,255,0.5)';
      v.fillRect(cb.x + 12, cb.y + 10, 14, 8);
      v.fillStyle = '#183029';
      v.fillRect(cb.x + 14, cb.y + 12, 10, 4);
      v.fillStyle = 'rgba(255,255,255,0.5)';
      v.fillRect(cb.x + 28, cb.y + 13, 12, 2);
      v.fillRect(cb.x + 42, cb.y + 9, 18, 10);
      v.fillStyle = '#183029';
      v.fillRect(cb.x + 44, cb.y + 11, 14, 6);
      v.fillStyle = pal.cyan;
      v.fillRect(cb.x + 46, cb.y + 13, 10, 2);
      v.fillStyle = pal.gold;
      v.fillRect(cb.x + cb.w - 26, cb.y + 8, 9, 9);
      v.fillStyle = pal.pink;
      v.fillRect(cb.x + cb.w - 15, cb.y + 11, 8, 8);
    }
    v.fillStyle = pal.woodHighlight;
    v.fillRect(cb.x + 2, cb.y + cb.h - 2, cb.w - 4, 3);
    this.hitBoxes.push({ selection: { kind: 'station', id: 'station:quest' }, x: cb.x, y: cb.y, w: cb.w, h: cb.h });

    // 5. Warm Brass Wall Sconces / Lanterns (clickable ambient daylight/night toggle!)
    const lampFlicker = Math.floor(this.elapsedSec * 6) % 2;
    for (const lamp of layout.wallLamps) {
      v.fillStyle = pal.outline;
      v.fillRect(lamp.x - 4, lamp.y - 1, 8, 11);
      v.fillStyle = pal.gold;
      v.fillRect(lamp.x - 3, lamp.y, 6, 3);
      v.fillStyle = lampFlicker === 0 ? '#fef08a' : pal.gold;
      v.fillRect(lamp.x - 2, lamp.y + 3, 4, 5);
      v.fillStyle = pal.white;
      v.fillRect(lamp.x - 1, lamp.y + 4, 2, 2);
      v.fillStyle = pal.woodDeep;
      v.fillRect(lamp.x - 1, lamp.y + 8, 2, 3);
      this.hitBoxes.push({
        ambient: { kind: 'lamp', x: lamp.x, y: lamp.y + 4 },
        x: lamp.x - 6,
        y: lamp.y - 3,
        w: 12,
        h: 16,
      });
    }

    // 6. South Guild Wooden Entrance Door (opens when subagents enter or leave!)
    const gd = layout.guildDoor;
    const isDoorOpen = this.doorOpenTimer > 0;
    v.fillStyle = pal.outline;
    v.fillRect(gd.x - 2, gd.y + 14, gd.w + 4, 14);
    v.fillStyle = pal.woodDark;
    v.fillRect(gd.x, gd.y + 16, gd.w, 10);
    if (isDoorOpen) {
      // Warm hallway light spilling in through open double doors
      v.fillStyle = 'rgba(255, 224, 130, 0.35)';
      v.fillRect(gd.x + 4, gd.y - 6, gd.w - 8, 24);
      v.fillStyle = pal.gold;
      v.fillRect(gd.x + 4, gd.y + 18, gd.w - 8, 6);
    } else {
      v.fillStyle = pal.woodMid;
      v.fillRect(gd.x + 3, gd.y + 17, gd.w - 6, 7);
      v.fillStyle = pal.gold;
      v.fillRect(gd.x + Math.floor(gd.w / 2) - 3, gd.y + 19, 2, 2);
      v.fillRect(gd.x + Math.floor(gd.w / 2) + 1, gd.y + 19, 2, 2);
    }

    // 7. Persian Guild Rug
    const r = layout.rug;
    v.fillStyle = pal.aoRgba;
    v.fillRect(r.x - 2, r.y + 2, r.w + 4, r.h + 2);
    v.fillStyle = pal.outline;
    v.fillRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
    v.fillStyle = pal.rugBorder;
    v.fillRect(r.x, r.y, r.w, r.h);
    v.fillStyle = pal.rugMain;
    v.fillRect(r.x + 3, r.y + 3, r.w - 6, r.h - 6);
    v.fillStyle = pal.rugPattern;
    v.fillRect(r.x + 6, r.y + 6, r.w - 12, r.h - 12);
    v.fillStyle = pal.rugCenter;
    v.fillRect(r.x + 10, r.y + 10, r.w - 20, r.h - 20);
    v.fillStyle = pal.gold;
    for (let rx = r.x + 14; rx < r.x + r.w - 14; rx += 16) {
      v.fillRect(rx, r.y + 7, 3, 2);
      v.fillRect(rx, r.y + r.h - 9, 3, 2);
    }
    for (let ry = r.y + 3; ry < r.y + r.h - 3; ry += 4) {
      v.fillRect(r.x - 3, ry, 3, 2);
      v.fillRect(r.x + r.w, ry, 3, 2);
    }

    // 8. Y-Sorted Draw Queue
    const drawables: { footY: number; draw: () => void }[] = [];
    const animF = Math.floor(this.elapsedSec * 5);

    const paperSprite = this.atlas.getProp('paperBall');
    for (const ball of this.paperBalls) {
      drawables.push({
        footY: ball.y - 6,
        draw: () => {
          v.fillStyle = pal.shadowRgba;
          v.fillRect(Math.round(ball.x - 4), Math.round(ball.y + 1), 8, 2);
          v.drawImage(paperSprite, Math.round(ball.x - 8), Math.round(ball.y - 9));
        },
      });
    }

    // Coffee Bar (light ambient interaction)
    const cm = layout.coffeeMachine;
    const coffeeSp = this.atlas.getCoffeeMachine(this.theme, Math.floor(this.elapsedSec * 3), this.coffeeBrewTimer > 0);
    drawables.push({
      footY: cm.y + cm.h,
      draw: () => {
        v.fillStyle = pal.shadowRgba;
        v.fillRect(cm.x + 2, cm.y + cm.h - 3, cm.w - 4, 5);
        v.drawImage(coffeeSp, cm.x, cm.y);
      },
    });
    this.hitBoxes.push({
      ambient: { kind: 'coffee', x: cm.x + cm.w / 2, y: cm.y + 4 },
      x: cm.x,
      y: cm.y,
      w: cm.w,
      h: cm.h,
    });

    // Server Rack (bound 1:1 to real `job/registered` & `job/settled`!)
    const sr = layout.serverRack;
    const rackSp = this.atlas.getServerRack(this.theme, animF);
    drawables.push({
      footY: sr.y + sr.h,
      draw: () => {
        v.fillStyle = pal.shadowRgba;
        v.fillRect(sr.x + 2, sr.y + sr.h - 3, sr.w - 4, 5);
        v.drawImage(rackSp, sr.x, sr.y);
        // Overlay exact real background job blade LEDs!
        const jobs = snapshot.jobs.slice(0, 4);
        jobs.forEach((job, i) => {
          const ly = sr.y + 8 + i * 7;
          const ledColor =
            job.status === 'running'
              ? (animF + i) % 2 === 0
                ? pal.cyan
                : pal.green
              : job.status === 'completed'
                ? pal.green
                : pal.red;
          v.fillStyle = ledColor;
          v.fillRect(sr.x + 6, ly, 4, 2);
          v.fillRect(sr.x + 12, ly, 10, 2);
        });
      },
    });
    this.hitBoxes.push({
      selection: { kind: 'station', id: 'station:job' },
      x: sr.x,
      y: sr.y,
      w: sr.w,
      h: sr.h,
    });

    // Sleeping Orange Guild Cat (light ambient petting)
    const cat = layout.guildCat;
    const catSp = this.atlas.getGuildCat(Math.floor(this.elapsedSec * 2.4), this.catHappyTimer > 0);
    drawables.push({
      footY: cat.y + cat.h,
      draw: () => {
        v.fillStyle = pal.shadowRgba;
        v.fillRect(cat.x + 2, cat.y + cat.h - 3, cat.w - 4, 4);
        v.drawImage(catSp, cat.x, cat.y);
      },
    });
    this.hitBoxes.push({
      ambient: { kind: 'cat', x: cat.x + cat.w / 2, y: cat.y + 4 },
      x: cat.x,
      y: cat.y,
      w: cat.w,
      h: cat.h,
    });

    // Potted Plants
    const plantSp = this.atlas.getPottedPlant(this.theme, Math.floor(this.elapsedSec * 1.4));
    for (const pl of layout.plants) {
      drawables.push({
        footY: pl.y + 26,
        draw: () => {
          v.fillStyle = pal.shadowRgba;
          v.fillRect(pl.x + 3, pl.y + 24, 16, 4);
          v.drawImage(plantSp, pl.x, pl.y);
        },
      });
    }

    // Subagent Craft Desks
    for (const desk of layout.subDesks) {
      const bot = snapshot.bots.find((b) => b.id === desk.botId);
      const isActive = Boolean(
        bot && !bot.exited && (bot.phase === 'thinking' || bot.phase === 'streaming' || bot.phase === 'tooling'),
      );
      const sp = this.atlas.getSubDesk(this.theme, animF, isActive);
      drawables.push({
        footY: desk.y + desk.h,
        draw: () => {
          v.fillStyle = pal.shadowRgba;
          v.fillRect(desk.x + 2, desk.y + desk.h - 3, desk.w - 4, 5);
          v.drawImage(sp, desk.x, desk.y);
        },
      });
    }

    // Center Lead Battlestation
    const cd = layout.cortexDesk;
    const cortexActive = snapshot.isRunning || (this.livePulse?.velocity ?? 0) > 10;
    const cortexErr = snapshot.bots[0]?.phase === 'error';
    const cortexSp = this.atlas.getCortexDesk(this.theme, animF, cortexActive, cortexErr);
    drawables.push({
      footY: cd.y + cd.h,
      draw: () => {
        v.fillStyle = pal.shadowRgba;
        v.fillRect(cd.x + 4, cd.y + cd.h - 4, cd.w - 8, 6);
        v.drawImage(cortexSp, cd.x, cd.y);
      },
    });
    this.hitBoxes.push({ selection: { kind: 'bot', id: 'main' }, x: cd.x, y: cd.y, w: cd.w, h: cd.h });

    // West Wing Code Bookshelves
    for (const shelf of layout.bookshelves) {
      const sp = this.atlas.getBookshelf(this.theme, shelf.sector.heat, shelf.sector.activeCount > 0);
      drawables.push({
        footY: shelf.y + shelf.h,
        draw: () => {
          v.fillStyle = pal.shadowRgba;
          v.fillRect(shelf.x + 2, shelf.y + shelf.h - 3, shelf.w - 4, 5);
          v.drawImage(sp, shelf.x, shelf.y);
        },
      });
      this.hitBoxes.push({
        selection: { kind: 'station', id: `sector:${shelf.sector.key}` },
        x: shelf.x,
        y: shelf.y,
        w: shelf.w,
        h: shelf.h,
      });
    }

    // East Wing Stations (Forge, Web Window, MCP Portals, Delivery Chest)
    for (const st of layout.stations) {
      const p = st.portal;
      const active = p.activeCount > 0;
      const sp =
        p.kind === 'shell'
          ? this.atlas.getShellForge(this.theme, animF, active)
          : p.kind === 'web'
            ? this.atlas.getWebWindow(this.theme, animF, active)
            : p.kind === 'deliverable'
              ? this.atlas.getDeliveryChest(this.theme, snapshot.kpis.deliverables > 0 || p.callCount > 0)
              : this.atlas.getMcpPortal(this.theme, animF, active);
      drawables.push({
        footY: st.y + st.h,
        draw: () => {
          v.fillStyle = pal.shadowRgba;
          v.fillRect(st.x + 3, st.y + st.h - 3, st.w - 6, 5);
          v.drawImage(sp, st.x, st.y);
        },
      });
      this.hitBoxes.push({
        selection: { kind: 'station', id: p.id },
        x: st.x,
        y: st.y,
        w: st.w,
        h: st.h,
      });
    }

    // Security Checkpoint Gate
    const sg = layout.securityGate;
    const gateSp = this.atlas.getSecurityGate(this.theme, snapshot.approvalGate.pending, Math.floor(this.elapsedSec * 4));
    drawables.push({
      footY: sg.y + sg.h,
      draw: () => {
        v.drawImage(gateSp, sg.x, sg.y);
      },
    });
    this.hitBoxes.push({ selection: { kind: 'gate' }, x: sg.x, y: sg.y, w: sg.w, h: sg.h });

    // Hydraulic Compactor Press
    const cp = layout.compactorPress;
    const pressSp = this.atlas.getCompactorPress(this.theme, snapshot.compaction.active, Math.floor(this.elapsedSec * 10));
    drawables.push({
      footY: cp.y + cp.h,
      draw: () => {
        v.fillStyle = pal.shadowRgba;
        v.fillRect(cp.x + 3, cp.y + cp.h - 3, cp.w - 6, 5);
        v.drawImage(pressSp, cp.x, cp.y);
      },
    });
    this.hitBoxes.push({ selection: { kind: 'compaction' }, x: cp.x, y: cp.y, w: cp.w, h: cp.h });

    // Living HD 28x36 Pixel Characters (exclude exited subagents who have walked out the door)
    for (const actor of this.actors.values()) {
      if (actor.exitStage === 'gone') continue;
      const fps = actor.pose === 'walk' || actor.pose === 'work' ? 7 : 2.5;
      const frame = Math.floor(actor.animTime * fps) % 4;
      const charSp = this.atlas.getCharacter(actor.roleIndex, actor.pose, frame);
      const ax = Math.round(actor.x);
      const ay = Math.round(actor.y);

      drawables.push({
        footY: ay,
        draw: () => {
          v.fillStyle = pal.shadowRgba;
          v.fillRect(ax - 8, ay - 3, 16, 4);
          v.fillRect(ax - 6, ay - 4, 12, 6);

          if (actor.caffeineTimer > 0) {
            v.fillStyle = 'rgba(255, 209, 71, 0.28)';
            v.fillRect(ax - 10, ay - 4, 20, 4);
          }

          v.save();
          if (actor.facingLeft) {
            v.translate(ax + 14, ay - 35);
            v.scale(-1, 1);
            v.drawImage(charSp, 0, 0);
          } else {
            v.drawImage(charSp, ax - 14, ay - 35);
          }
          v.restore();

          if (actor.carryProp) {
            const propSp = this.atlas.getProp(actor.carryProp);
            v.drawImage(propSp, ax - 8, ay - 47);
          }
        },
      });

      this.hitBoxes.push({
        selection: { kind: 'bot', id: actor.id },
        x: ax - 14,
        y: ay - 36,
        w: 28,
        h: 38,
      });
    }

    drawables.sort((a, b) => a.footY - b.footY);
    for (const item of drawables) item.draw();

    // 9. Parallel Helper Drones for real concurrent in-flight calls
    const droneFrame = Math.floor(this.elapsedSec * 16) % 2;
    snapshot.activeFlights.forEach((flight, idx) => {
      const actor = this.actors.get(flight.agentId);
      const dest = resolvePixelStationPoint(layout, flight);
      const fromX = actor ? actor.x : layout.cortexDesk.seatX;
      const fromY = actor ? actor.y - 18 : layout.cortexDesk.y + 12;
      const rawT = (this.elapsedSec * 1.1 + idx * 0.27) % 2;
      const t = rawT <= 1 ? rawT : 2 - rawT;
      const dx = Math.round(fromX + (dest.stationX - fromX) * t);
      const dy = Math.round(fromY + (dest.stationY - 12 - fromY) * t - Math.sin(t * Math.PI) * 18);
      const col =
        flight.category === 'shell'
          ? pal.orange
          : flight.category === 'mcp' || flight.category === 'web'
            ? pal.purple
            : pal.green;
      const droneSp = this.atlas.getHelperDrone(droneFrame, col);
      v.drawImage(droneSp, dx - 8, dy - 8);
    });

    // 10. Carrier Pigeons for real web fetches
    const pigFrame = Math.floor(this.elapsedSec * 10) % 2;
    const pigSp = this.atlas.getPigeon(pigFrame);
    for (const pig of this.pigeons) {
      const t = pig.progress <= 1 ? pig.progress : 2 - pig.progress;
      const px = Math.round(pig.x + t * 56);
      const py = Math.round(pig.y - Math.sin(t * Math.PI * 0.5) * 52);
      v.drawImage(pigSp, px - 9, py - 7);
    }

    // 11. Inter-Agent Flying Packets (Team messages & Handoff scrolls)
    for (const pkt of this.flyingPackets) {
      const t = Math.min(1, pkt.progress);
      const px = Math.round(pkt.fromX + (pkt.toX - pkt.fromX) * t);
      const py = Math.round(pkt.fromY + (pkt.toY - pkt.fromY) * t - Math.sin(t * Math.PI) * 32);
      const propKind = pkt.kind === 'summary' || pkt.kind === 'handoff' ? 'summaryTome' : 'envelope';
      const propSp = this.atlas.getProp(propKind);
      v.drawImage(propSp, px - 8, py - 8);
    }

    // 12. Pixel Particles
    for (const pt of this.particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      v.save();
      v.globalAlpha = alpha;
      v.fillStyle = pt.color;
      if (pt.kind === 'heart') {
        const px = Math.round(pt.x);
        const py = Math.round(pt.y);
        v.fillRect(px - 3, py - 1, 3, 2);
        v.fillRect(px + 1, py - 1, 3, 2);
        v.fillRect(px - 2, py + 1, 5, 2);
        v.fillRect(px - 1, py + 3, 3, 1);
        v.fillRect(px, py + 4, 1, 1);
      } else if (pt.kind === 'zzz') {
        const px = Math.round(pt.x);
        const py = Math.round(pt.y);
        v.fillRect(px, py, 4, 1);
        v.fillRect(px + 2, py + 1, 1, 1);
        v.fillRect(px + 1, py + 2, 1, 1);
        v.fillRect(px, py + 3, 4, 1);
      } else {
        v.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
      }
      v.restore();
    }

    // 13. HD-2D Atmospheric Lighting Bloom & Floating Dust Motes
    const addGlow = (gx: number, gy: number, rad: number, color: string) => {
      const grad = v.createRadialGradient(gx, gy, 4, gx, gy, rad);
      grad.addColorStop(0, color);
      grad.addColorStop(1, 'transparent');
      v.fillStyle = grad;
      v.fillRect(gx - rad, gy - rad, rad * 2, rad * 2);
    };

    for (const lamp of layout.wallLamps) {
      addGlow(lamp.x, lamp.y + 6, 48, pal.lampGlowRgba);
    }
    const forgeSt = layout.stations.find((s) => s.portal.kind === 'shell');
    if (forgeSt) {
      addGlow(forgeSt.x + 19, forgeSt.y + 30, forgeSt.portal.activeCount > 0 ? 58 : 34, pal.fireGlowRgba);
    }
    for (const st of layout.stations) {
      if (st.portal.kind === 'mcp') {
        addGlow(st.x + st.w / 2, st.y + st.h / 2, st.portal.activeCount > 0 ? 52 : 30, pal.portalGlowRgba);
      }
    }
    if (this.theme === 'dark') {
      addGlow(cd.x + cd.w / 2, cd.y + 14, snapshot.isRunning ? 96 : 74, pal.lampGlowRgba);
    }

    for (let i = 0; i < 12; i += 1) {
      const mx = Math.round(((i * 63 + this.elapsedSec * (5 + (i % 3) * 2)) % (w - 40)) + 20);
      const my = Math.round(wh + 16 + ((i * 41 + Math.sin(this.elapsedSec * 1.4 + i) * 18) % (h - wh - 36)));
      const blink = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(this.elapsedSec * 2.6 + i * 1.9));
      v.fillStyle =
        this.theme === 'dark'
          ? `rgba(255, 224, 118, ${blink.toFixed(2)})`
          : `rgba(255, 255, 240, ${(blink * 0.7).toFixed(2)})`;
      v.fillRect(mx, my, 2, 2);
    }
  }

  private renderCrispOverlays(
    ctx: CanvasRenderingContext2D,
    pal: PixelGuildPalette,
    layout: PixelRoomLayout,
    snapshot: FactorySnapshot,
  ): void {
    const uiFont = '"PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei UI", system-ui, -apple-system, sans-serif';

    const drawGlassSign = (vx: number, vy: number, text: string, accent?: string, active = false) => {
      const s = this.virtualToScreen(vx, vy);
      ctx.save();
      ctx.font = `600 10.5px ${uiFont}`;
      const tw = ctx.measureText(text).width + 14;
      const x = Math.round(s.x - tw / 2);
      const y = Math.round(s.y - 8);
      const h = 17;
      ctx.fillStyle = this.theme === 'dark' ? 'rgba(10, 12, 20, 0.84)' : 'rgba(28, 22, 18, 0.82)';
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

    // Bookshelf signs + real in-flight filename pill
    for (const shelf of layout.bookshelves) {
      const label = friendlySectorLabel(shelf.sector.key, shelf.sector.label);
      const isHot = shelf.sector.activeCount > 0;
      drawGlassSign(
        shelf.x + shelf.w / 2,
        shelf.y + shelf.h + 6,
        label,
        isHot ? pal.gold : shelf.sector.heat > 0.5 ? pal.orange : pal.green,
        isHot,
      );
      if (isHot && shelf.sector.recentFiles[0]) {
        drawGlassSign(shelf.x + shelf.w / 2, shelf.y - 6, shelf.sector.recentFiles[0].slice(0, 16), pal.cyan, true);
      }
    }

    // East wing stations
    for (const st of layout.stations) {
      const label =
        st.portal.kind === 'shell'
          ? '终端熔炉'
          : st.portal.kind === 'web'
            ? '信鸽窗台'
            : st.portal.kind === 'deliverable'
              ? '交付宝箱'
              : `传送门 · ${st.portal.label.slice(0, 6)}`;
      drawGlassSign(
        st.x + st.w / 2,
        st.y + st.h + 6,
        label,
        st.portal.activeCount > 0 ? pal.gold : pal.purple,
        st.portal.activeCount > 0,
      );
    }

    // Running jobs indicator on Server Rack
    const runningJobs = snapshot.jobs.filter((j) => j.status === 'running').length;
    if (runningJobs > 0) {
      drawGlassSign(
        layout.serverRack.x + layout.serverRack.w / 2,
        layout.serverRack.y - 6,
        `后台任务 ${runningJobs}`,
        pal.cyan,
        true,
      );
    }

    // Gate & Compactor signs
    drawGlassSign(
      layout.securityGate.x + layout.securityGate.w / 2,
      layout.securityGate.y + layout.securityGate.h + 7,
      snapshot.approvalGate.pending ? '等待审批' : '安全闸机',
      snapshot.approvalGate.pending ? pal.red : pal.green,
      snapshot.approvalGate.pending,
    );
    const pct = Math.round(snapshot.compaction.contextPressure * 100);
    drawGlassSign(
      layout.compactorPress.x + layout.compactorPress.w / 2,
      layout.compactorPress.y + layout.compactorPress.h + 7,
      `上下文压实 ${pct}%`,
      pct > 75 ? pal.red : pal.purple,
      snapshot.compaction.active,
    );

    // Living Characters Nameplates & Live Speech Bubbles
    for (const actor of this.actors.values()) {
      if (actor.exitStage === 'gone') continue;
      const s = this.virtualToScreen(actor.x, actor.y + 6);
      ctx.save();
      ctx.font = `600 10.5px ${uiFont}`;
      const name = actor.label.slice(0, 12);
      const nw = ctx.measureText(name).width + 12;
      ctx.fillStyle = 'rgba(10, 12, 20, 0.86)';
      ctx.beginPath();
      ctx.roundRect(Math.round(s.x - nw / 2), Math.round(s.y - 2), nw, 16, 4);
      ctx.fill();
      ctx.strokeStyle = actor.isMain ? 'rgba(244, 208, 111, 0.45)' : 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = actor.isMain ? pal.gold : '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name, Math.round(s.x), Math.round(s.y + 6.5));
      ctx.restore();

      if (actor.speechText) {
        const bs = this.virtualToScreen(actor.x, actor.y - (actor.carryProp ? 54 : 42));
        ctx.save();
        ctx.font = `600 11px ${uiFont}`;
        const bw = ctx.measureText(actor.speechText).width + 16;
        const bx = Math.round(bs.x - bw / 2);
        const by = Math.round(bs.y - 12);
        ctx.fillStyle = 'rgba(252, 249, 240, 0.96)';
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, 20, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(24, 20, 36, 0.72)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Tail pointer
        ctx.fillStyle = 'rgba(252, 249, 240, 0.96)';
        ctx.beginPath();
        ctx.moveTo(bs.x - 4, by + 19);
        ctx.lineTo(bs.x + 4, by + 19);
        ctx.lineTo(bs.x, by + 24);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#14111f';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(actor.speechText, Math.round(bs.x), by + 10.5);
        ctx.restore();
      }
    }

    // Hover & Selection Rim Brackets
    const drawCornerBrackets = (box: HitBox, color: string) => {
      const p1 = this.virtualToScreen(box.x - 3, box.y - 3);
      const p2 = this.virtualToScreen(box.x + box.w + 3, box.y + box.h + 3);
      const l = Math.round(p1.x);
      const t = Math.round(p1.y);
      const r = Math.round(p2.x);
      const b = Math.round(p2.y);
      const arm = 9;
      ctx.save();
      ctx.fillStyle = color;
      ctx.fillRect(l, t, arm, 2);
      ctx.fillRect(l, t, 2, arm);
      ctx.fillRect(r - arm, t, arm, 2);
      ctx.fillRect(r - 2, t, 2, arm);
      ctx.fillRect(l, b - 2, arm, 2);
      ctx.fillRect(l, b - arm, 2, arm);
      ctx.fillRect(r - arm, b - 2, arm, 2);
      ctx.fillRect(r - 2, b - arm, 2, arm);
      ctx.restore();
    };

    if (this.hoveredHit) drawCornerBrackets(this.hoveredHit, pal.gold);
    if (this.selection) {
      const selBox = this.hitBoxes.find(
        (b) => b.selection && JSON.stringify(b.selection) === JSON.stringify(this.selection),
      );
      if (selBox) drawCornerBrackets(selBox, pal.cyan);
    }

    // Subtle Floating Event Tags
    for (const tag of this.tags) {
      const ps = this.virtualToScreen(tag.x, tag.y);
      ctx.save();
      ctx.globalAlpha = Math.min(1, (tag.life / tag.maxLife) * 1.4);
      ctx.font = `700 11px ${uiFont}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillText(tag.text, Math.round(ps.x) + 1, Math.round(ps.y) + 1);
      ctx.fillStyle = tag.color;
      ctx.fillText(tag.text, Math.round(ps.x), Math.round(ps.y));
      ctx.restore();
    }

    // Real Approval Stamp Notification
    if (this.stampBanner) {
      const ratio = Math.min(1, (this.stampBanner.life / this.stampBanner.maxLife) * 1.5);
      ctx.save();
      ctx.translate(this.width / 2, this.height * 0.42);
      ctx.rotate(-0.08);
      ctx.globalAlpha = ratio;
      const col = this.stampBanner.allowed ? pal.green : pal.red;
      const label = this.stampBanner.allowed ? '✓ 安全审批已放行' : '✕ 安全审批已驳回';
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

    // Real Turn Completed Banner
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
      ctx.strokeStyle = 'rgba(244, 208, 111, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = pal.gold;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, 0, 0.5);
      ctx.restore();
    }
  }
}
