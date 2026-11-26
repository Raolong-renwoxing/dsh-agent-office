import type {
  AgentBotState,
  FactorySnapshot,
  PortalState,
  SectorState,
  ToolFlight,
} from '../../shared/types.ts';
import type { CharacterPose } from './sprites.ts';

export interface PixelRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface RoomBookshelf extends PixelRect {
  readonly sector: SectorState;
  readonly standX: number;
  readonly standY: number;
}

export interface RoomStation extends PixelRect {
  readonly portal: PortalState;
  readonly standX: number;
  readonly standY: number;
}

export interface RoomSubDesk extends PixelRect {
  readonly botId: string;
  readonly seatX: number;
  readonly seatY: number;
}

export interface StudioGymZone {
  readonly matRect: PixelRect;
  readonly treadmill: PixelRect & { readonly standX: number; readonly standY: number };
  readonly barbellRack: PixelRect & { readonly standX: number; readonly standY: number };
  readonly dumbbellRack: PixelRect;
}

export interface StudioBasketballCourt {
  readonly courtRect: PixelRect;
  readonly hoopX: number;
  readonly hoopY: number;
  readonly ballX: number;
  readonly ballY: number;
  readonly shootX: number;
  readonly shootY: number;
}

export interface PixelRoomLayout {
  readonly width: number;
  readonly height: number;
  readonly wallHeight: number;
  readonly rug: PixelRect;
  readonly cortexDesk: PixelRect & { readonly seatX: number; readonly seatY: number };
  readonly coffeeMachine: PixelRect & { readonly standX: number; readonly standY: number };
  readonly guildCat: PixelRect;
  readonly serverRack: PixelRect & { readonly standX: number; readonly standY: number };
  readonly securityGate: PixelRect & { readonly standX: number; readonly standY: number };
  readonly compactorPress: PixelRect & { readonly standX: number; readonly standY: number };
  readonly guildDoor: PixelRect & { readonly entryX: number; readonly entryY: number };
  readonly chalkboard: PixelRect & { readonly standX: number; readonly standY: number };
  readonly gymZone: StudioGymZone;
  readonly basketballCourt: StudioBasketballCourt;
  readonly bookshelves: readonly RoomBookshelf[];
  readonly stations: readonly RoomStation[];
  readonly subDesks: readonly RoomSubDesk[];
  readonly plants: readonly { readonly x: number; readonly y: number }[];
  readonly windows: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[];
  readonly wallLamps: readonly { readonly x: number; readonly y: number }[];
}

export interface PixelActor {
  id: string;
  label: string;
  roleIndex: number;
  isMain: boolean;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facingLeft: boolean;
  /** True 360° world heading in radians (0 = +Y south, -PI/2 = +X east, PI = -Y north). */
  yaw: number;
  pose: CharacterPose;
  animTime: number;
  carryProp?: 'envelope' | 'coffeeCup' | 'warrant' | 'summaryTome';
  speechText?: string;
  speechTimer: number;
  idleActivity: 'desk' | 'coffee' | 'stroll' | 'nap' | 'cat' | 'basketball' | 'gym';
  idleTimer: number;
  idleGoalX: number;
  idleGoalY: number;
  caffeineTimer: number;
  /** Subagent graceful exit phase: walk to lead to hand over scroll -> walk out studio glass door */
  exitStage?: 'handoff' | 'leaving' | 'gone';
}

export interface FloorPaperBall {
  id: number;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  sucking: boolean;
  suckProgress: number;
}

export interface FlyingPigeon {
  id: string;
  x: number;
  y: number;
  progress: number;
  returning: boolean;
}

export function computePixelRoomLayout(snapshot: FactorySnapshot): PixelRoomLayout {
  const width = 640;
  const height = 408;
  const wallHeight = 62;

  const cx = 300;
  const cy = 182;

  // Modern Nordic acoustic rug under the central Master Standing Desk
  const rug: PixelRect = {
    x: cx - 96,
    y: cy - 40,
    w: 196,
    h: 96,
  };

  const cortexDesk = {
    x: cx - 44,
    y: cy - 24,
    w: 86,
    h: 48,
    seatX: cx,
    seatY: cy + 32,
  };

  // Upper-left Silicon Valley pour-over espresso bar
  const coffeeMachine = {
    x: 24,
    y: wallHeight + 4,
    w: 32,
    h: 36,
    standX: 66,
    standY: wallHeight + 34,
  };

  // Upper-right blinking Server Rack (bound 1:1 to real DSH background jobs!)
  const serverRack = {
    x: width - 56,
    y: wallHeight + 4,
    w: 30,
    h: 40,
    standX: width - 70,
    standY: wallHeight + 38,
  };

  // Ceramic Lucky Cat perch at the southeast corner of the central engineering rug
  const guildCat: PixelRect = {
    x: rug.x + rug.w - 24,
    y: rug.y + rug.h - 24,
    w: 28,
    h: 24,
  };

  // North Loft: Subagent standing pod desks (1-4)
  const workers = snapshot.bots.filter((b) => !b.isMain).slice(0, 4);
  const deskW = 46;
  const deskH = 34;
  const deskSpacing = 92;
  const startDeskX = cx - Math.floor(((workers.length - 1) * deskSpacing) / 2);
  const subDesks: RoomSubDesk[] = workers.map((bot, i) => {
    const dx = Math.max(118, Math.min(width - 146, startDeskX + i * deskSpacing - Math.floor(deskW / 2)));
    const dy = wallHeight + 10;
    return {
      botId: bot.id,
      x: dx,
      y: dy,
      w: deskW,
      h: deskH,
      seatX: dx + Math.floor(deskW / 2),
      seatY: dy + deskH + 6,
    };
  });

  // West Wing (Upper-Mid): Modern Oak & Steel Code Repo Shelves (keeps Southwest Gym 100% clear!)
  const rawSectors: SectorState[] =
    snapshot.sectors.length > 0
      ? [...snapshot.sectors]
      : [
          {
            key: 'workspace',
            label: 'workspace/',
            readCount: 0,
            writeCount: 0,
            activeCount: 0,
            heat: 0.06,
            recentFiles: [],
            lastTouchedAt: 0,
          },
        ];
  const shelvesList = rawSectors.slice(0, 4);
  const shelfW = 48;
  const shelfH = 36;
  const shelfStartY = 114;
  const shelfGapY = shelvesList.length >= 4 ? 38 : 46;
  const bookshelves: RoomBookshelf[] = shelvesList.map((sector, idx) => {
    const sx = 22;
    const sy = shelfStartY + idx * shelfGapY;
    return {
      sector,
      x: sx,
      y: sy,
      w: shelfW,
      h: shelfH,
      standX: sx + shelfW + 16,
      standY: sy + 24,
    };
  });

  // East Wing (Upper-Mid): Compute/CI Terminal Pod, Web Uplink, API Cloud Hub, Launch Pod (keeps Southeast Half-Court 100% clear!)
  const defaultStations: PortalState[] =
    snapshot.portals.length > 0
      ? [...snapshot.portals]
      : [
          {
            id: 'station:shell',
            label: '算力终端',
            kind: 'shell',
            callCount: 0,
            activeCount: 0,
            errorCount: 0,
            lastCalledAt: 0,
          },
        ];
  const portalsList = defaultStations.slice(0, 4);
  const stStartY = 114;
  const stGapY = portalsList.length >= 4 ? 36 : 44;
  const stations: RoomStation[] = portalsList.map((portal, idx) => {
    const w = portal.kind === 'shell' ? 54 : portal.kind === 'web' ? 46 : 44;
    const h = portal.kind === 'deliverable' ? 36 : 38;
    const sx = width - w - 22;
    const sy = stStartY + idx * stGapY;
    return {
      portal,
      x: sx,
      y: sy,
      w,
      h,
      standX: sx - 16,
      standY: sy + Math.floor(h * 0.72),
    };
  });

  // South-Center Utility Corridor: Glass Biometric Security Turnstile + Aluminum Context Compressor + Glass Studio Door
  const southY = 330;
  const securityGate = {
    x: 216,
    y: southY,
    w: 60,
    h: 38,
    standX: 246,
    standY: southY - 8,
  };

  const guildDoor = {
    x: 290,
    y: height - 28,
    w: 44,
    h: 24,
    entryX: 312,
    entryY: height - 34,
  };

  const compactorPress = {
    x: 344,
    y: southY,
    w: 56,
    h: 38,
    standX: 330,
    standY: southY + 16,
  };

  // Southwest Silicon Valley Mini Gym Zone (Rubber Mat + Motorized Treadmill + Olympic Barbell Rack + Dumbbell Rack)
  const gymZone: StudioGymZone = {
    matRect: { x: 14, y: 286, w: 184, h: 112 },
    treadmill: { x: 32, y: 306, w: 46, h: 36, standX: 90, standY: 324 },
    barbellRack: { x: 122, y: 326, w: 50, h: 42, standX: 148, standY: 374 },
    dumbbellRack: { x: 24, y: 360, w: 40, h: 24 },
  };

  // Southeast Silicon Valley Indoor Half-Court Basketball Zone (Golden Maple Court + Glass Hoop + Interactive Basketball)
  const basketballCourt: StudioBasketballCourt = {
    courtRect: { x: 418, y: 274, w: 208, h: 124 },
    hoopX: 604,
    hoopY: 338,
    ballX: 520,
    ballY: 342,
    shootX: 500,
    shootY: 342,
  };

  // Perforated Monstera `.vox` plants accenting the loft corners & zone dividers
  const plants = [
    { x: 100, y: wallHeight + 6 },
    { x: width - 118, y: wallHeight + 6 },
    { x: 110, y: 242 },
    { x: 466, y: 226 },
  ];

  const windows = [
    { x: 88, y: 12, w: 62, h: 38 },
    { x: width - 150, y: 12, w: 62, h: 38 },
  ];

  const chalkboard = {
    x: cx - 58,
    y: 12,
    w: 116,
    h: 36,
    standX: cx,
    standY: wallHeight + 18,
  };

  const wallLamps = [
    { x: 46, y: 20 },
    { x: cx - 84, y: 20 },
    { x: cx + 84, y: 20 },
    { x: width - 46, y: 20 },
  ];

  return {
    width,
    height,
    wallHeight,
    rug,
    cortexDesk,
    coffeeMachine,
    guildCat,
    serverRack,
    securityGate,
    compactorPress,
    guildDoor,
    chalkboard,
    gymZone,
    basketballCourt,
    bookshelves,
    stations,
    subDesks,
    plants,
    windows,
    wallLamps,
  };
}

export function resolvePixelStationPoint(
  layout: PixelRoomLayout,
  flight: ToolFlight,
): { x: number; y: number; stationX: number; stationY: number } {
  if (flight.targetKind === 'sector') {
    const shelf = layout.bookshelves.find((b) => b.sector.key === flight.targetId) ?? layout.bookshelves[0];
    if (shelf) {
      return {
        x: shelf.standX,
        y: shelf.standY,
        stationX: shelf.x + shelf.w / 2,
        stationY: shelf.y + shelf.h / 2,
      };
    }
  }
  if (flight.targetKind === 'quest') {
    return {
      x: layout.chalkboard.standX,
      y: layout.chalkboard.standY,
      stationX: layout.chalkboard.x + layout.chalkboard.w / 2,
      stationY: layout.chalkboard.y + layout.chalkboard.h / 2,
    };
  }
  if (flight.targetKind === 'job') {
    return {
      x: layout.serverRack.standX,
      y: layout.serverRack.standY,
      stationX: layout.serverRack.x + layout.serverRack.w / 2,
      stationY: layout.serverRack.y + layout.serverRack.h / 2,
    };
  }
  if (flight.targetKind !== 'cortex') {
    const st = layout.stations.find((s) => s.portal.id === flight.targetId) ?? layout.stations[0];
    if (st) {
      return {
        x: st.standX,
        y: st.standY,
        stationX: st.x + st.w / 2,
        stationY: st.y + st.h / 2,
      };
    }
  }
  return {
    x: layout.cortexDesk.seatX,
    y: layout.cortexDesk.seatY,
    stationX: layout.cortexDesk.x + layout.cortexDesk.w / 2,
    stationY: layout.cortexDesk.y + layout.cortexDesk.h / 2,
  };
}

export function homePointForBot(layout: PixelRoomLayout, bot: AgentBotState): { x: number; y: number } {
  if (bot.isMain) {
    return { x: layout.cortexDesk.seatX, y: layout.cortexDesk.seatY };
  }
  const desk = layout.subDesks.find((d) => d.botId === bot.id);
  if (desk) return { x: desk.seatX, y: desk.seatY };
  return { x: layout.cortexDesk.seatX + 54, y: layout.cortexDesk.seatY };
}

export function shortActionBubble(flight: ToolFlight): string {
  const file = flight.filePath ? flight.filePath.split(/[/\\]/).pop() : undefined;
  switch (flight.category) {
    case 'fs_read':
      return file ? `查阅 ${file}` : '翻阅代码库…';
    case 'fs_write':
      return file ? `编辑 ${file}` : '编写代码中…';
    case 'shell':
      return flight.argsPreview ? `终端 · ${flight.argsPreview.slice(0, 11)}` : '算力终端运行中';
    case 'web':
      return '全网检索中';
    case 'mcp':
      return `连接 ${flight.targetId.replace(/^mcp:/, '').slice(0, 10)}`;
    case 'quest':
      return '更新敏捷看板';
    case 'job':
      return '巡检后台集群';
    case 'deliverable':
      return '发布交付成果';
    default:
      return flight.toolName.slice(0, 14);
  }
}

export function updateActorBehavior(
  actor: PixelActor,
  bot: AgentBotState,
  layout: PixelRoomLayout,
  dt: number,
  elapsedSec: number,
): void {
  actor.animTime += dt;
  if (actor.speechTimer > 0) {
    actor.speechTimer = Math.max(0, actor.speechTimer - dt);
    if (actor.speechTimer === 0) actor.speechText = undefined;
  }
  if (actor.caffeineTimer > 0) {
    actor.caffeineTimer = Math.max(0, actor.caffeineTimer - dt);
  }

  const home = homePointForBot(layout, bot);
  const speed = actor.caffeineTimer > 0 ? 132 : 108;

  // Priority 0: Subagent gracefully handing over scroll & walking out the Guild Door!
  if (!bot.isMain && bot.exited) {
    if (!actor.exitStage) {
      actor.exitStage = 'handoff';
      actor.carryProp = bot.exitReason === 'completed' ? 'summaryTome' : undefined;
      actor.speechText = bot.exitReason === 'completed' ? '交付成果卷轴' : '回报任务结束';
      actor.speechTimer = 2.0;
    }
    if (actor.exitStage === 'handoff') {
      actor.targetX = layout.cortexDesk.seatX + 24;
      actor.targetY = layout.cortexDesk.seatY + 2;
      const arrived = stepWalkAvoidingDesk(actor, layout, speed * 1.05, dt, 'cheer');
      if (arrived) {
        actor.exitStage = 'leaving';
        actor.carryProp = undefined;
        actor.speechText = '先行告退~';
        actor.speechTimer = 1.6;
      }
      return;
    }
    if (actor.exitStage === 'leaving') {
      actor.targetX = layout.guildDoor.entryX;
      actor.targetY = layout.guildDoor.entryY + 8;
      const arrived = stepWalkAvoidingDesk(actor, layout, speed, dt, 'idle');
      if (arrived) {
        actor.exitStage = 'gone';
      }
      return;
    }
    return;
  } else {
    actor.exitStage = undefined;
  }

  // Priority 1: Real Awaiting Approval -> physically stand in queue at Security Gate
  if (bot.phase === 'awaiting_approval') {
    const pace = Math.sin(elapsedSec * 3.8) * 10;
    actor.targetX = layout.securityGate.standX + pace;
    actor.targetY = layout.securityGate.standY;
    actor.carryProp = 'warrant';
    if (!actor.speechText) {
      actor.speechText = '闸机待审批';
      actor.speechTimer = 1.8;
    }
    stepWalkAvoidingDesk(actor, layout, speed * 1.15, dt, 'carry');
    return;
  }

  // Priority 2: Real Compaction active -> operate Hydraulic Compactor Press
  if (bot.phase === 'compacting') {
    actor.targetX = layout.compactorPress.standX;
    actor.targetY = layout.compactorPress.standY;
    actor.carryProp = undefined;
    if (!actor.speechText) {
      actor.speechText = '压实上下文…';
      actor.speechTimer = 1.6;
    }
    stepWalkAvoidingDesk(actor, layout, speed * 1.1, dt, 'work');
    return;
  }

  // Priority 3: Strict 1:1 In-Flight Tool Lock -> stay working at target station until real `tool/result`!
  if (bot.activeTools.length > 0) {
    const primary = bot.activeTools[0];
    const dest = resolvePixelStationPoint(layout, primary);
    actor.targetX = dest.x;
    actor.targetY = dest.y;
    actor.carryProp = primary.category === 'fs_read' ? 'envelope' : undefined;
    actor.speechText = shortActionBubble(primary);
    actor.speechTimer = 0.6;
    const arrived = stepWalkAvoidingDesk(actor, layout, speed * 1.2, dt, 'work');
    if (arrived) {
      actor.facingLeft = dest.stationX < actor.x;
      turnActorYaw(actor, Math.atan2(-(dest.stationX - actor.x), dest.stationY - actor.y), dt);
    }
    return;
  }

  // Priority 4: Real Retrying / Error
  if (bot.phase === 'retrying' || bot.phase === 'error') {
    actor.targetX = home.x;
    actor.targetY = home.y;
    actor.carryProp = undefined;
    if (!actor.speechText) {
      actor.speechText = bot.phase === 'retrying' ? '请求重试中…' : '遇到异常';
      actor.speechTimer = 1.6;
    }
    const arrived = stepWalkAvoidingDesk(actor, layout, speed, dt, 'alert');
    if (arrived) turnActorYaw(actor, 0, dt);
    return;
  }

  // Priority 5: Real Thinking / Streaming at desk
  if (bot.phase === 'thinking' || bot.phase === 'streaming') {
    actor.targetX = home.x;
    actor.targetY = home.y;
    actor.carryProp = undefined;
    const arrived = stepWalkAvoidingDesk(actor, layout, speed * 1.15, dt, 'work');
    if (arrived) {
      // Face the monitors on the desk directly north of the seat!
      turnActorYaw(actor, Math.PI, dt);
    }
    if (arrived && !actor.speechText && bot.lastThoughtSnippet && Math.random() < dt * 0.5) {
      const clean = bot.lastThoughtSnippet.replace(/\s+/g, ' ').trim();
      actor.speechText = clean.slice(0, 15) + (clean.length > 15 ? '…' : '');
      actor.speechTimer = 2.2;
    }
    return;
  }

  // Priority 6: Silicon Valley Studio Standby Life (Half-Court Hoops, Mini Gym, Pour-Over Coffee, Office Cat)
  actor.idleTimer -= dt;
  if (actor.idleTimer <= 0) {
    const roll = Math.random();
    if (bot.phase === 'completed' && roll < 0.2) {
      actor.idleActivity = 'desk';
      actor.idleGoalX = home.x;
      actor.idleGoalY = home.y;
      actor.idleTimer = 3.2;
      actor.speechText = '迭代已上线 ★';
      actor.speechTimer = 2.0;
      actor.carryProp = undefined;
    } else if (roll < 0.44) {
      actor.idleActivity = 'basketball';
      actor.idleGoalX = layout.basketballCourt.shootX + (Math.random() - 0.5) * 28;
      actor.idleGoalY = layout.basketballCourt.shootY + (Math.random() - 0.5) * 24;
      actor.idleTimer = 5.2;
      actor.speechText = '来局半场投篮 🏀';
      actor.speechTimer = 1.8;
      actor.carryProp = undefined;
    } else if (roll < 0.66) {
      actor.idleActivity = 'gym';
      const useTreadmill = Math.random() < 0.55;
      actor.idleGoalX = useTreadmill ? layout.gymZone.treadmill.standX : layout.gymZone.barbellRack.standX;
      actor.idleGoalY = useTreadmill ? layout.gymZone.treadmill.standY : layout.gymZone.barbellRack.standY;
      actor.idleTimer = 5.0;
      actor.speechText = useTreadmill ? '跑会儿步醒脑 🏃' : '撸铁充电 💪';
      actor.speechTimer = 1.8;
      actor.carryProp = undefined;
    } else if (roll < 0.82) {
      actor.idleActivity = 'coffee';
      actor.idleGoalX = layout.coffeeMachine.standX + (Math.random() - 0.5) * 10;
      actor.idleGoalY = layout.coffeeMachine.standY;
      actor.idleTimer = 4.6;
      actor.speechText = '冲杯瑰夏手冲 ☕';
      actor.speechTimer = 1.6;
    } else if (roll < 0.92) {
      actor.idleActivity = 'cat';
      actor.idleGoalX = layout.guildCat.x - 10;
      actor.idleGoalY = layout.guildCat.y + 10;
      actor.idleTimer = 4.0;
      actor.speechText = '摸摸招财猫~';
      actor.speechTimer = 1.6;
      actor.carryProp = undefined;
    } else {
      actor.idleActivity = 'stroll';
      actor.idleGoalX = layout.rug.x + 22 + Math.random() * Math.max(30, layout.rug.w - 44);
      actor.idleGoalY = layout.rug.y + 52 + Math.random() * 24;
      actor.idleTimer = 3.8;
      actor.carryProp = undefined;
    }
  }

  actor.targetX = actor.idleGoalX;
  actor.targetY = actor.idleGoalY;
  const arrivedPose: CharacterPose =
    actor.idleActivity === 'gym'
      ? 'work'
      : actor.idleActivity === 'basketball'
        ? 'cheer'
        : actor.idleActivity === 'nap'
          ? 'sleep'
          : bot.phase === 'completed' && actor.idleActivity === 'desk'
            ? 'cheer'
            : 'idle';
  const arrived = stepWalkAvoidingDesk(actor, layout, speed * 0.62, dt, arrivedPose);
  if (arrived && actor.idleActivity === 'coffee') {
    actor.carryProp = 'coffeeCup';
  }
  if (arrived && actor.idleActivity === 'basketball') {
    // Face East toward the glass basketball hoop!
    turnActorYaw(actor, -Math.PI / 2, dt);
  }
  if (arrived && actor.idleActivity === 'gym') {
    turnActorYaw(actor, Math.PI, dt);
  }
}

/**
 * Simple corridor steering around the solid center mahogany desk so characters
 * never walk straight through the battlestation.
 */
function stepWalkAvoidingDesk(
  actor: PixelActor,
  layout: PixelRoomLayout,
  speed: number,
  dt: number,
  arrivedPose: CharacterPose,
): boolean {
  let wpX = actor.targetX;
  let wpY = actor.targetY;

  const d = layout.cortexDesk;
  const padX = 8;
  const minX = d.x - padX;
  const maxX = d.x + d.w + padX;
  const minY = d.y - 4;
  const maxY = d.y + d.h - 2;

  const crossesVert = (actor.y < minY && wpY > maxY) || (actor.y > maxY && wpY < minY);
  const insideHoriz = actor.x > minX && actor.x < maxX && wpX > minX && wpX < maxX;
  if (crossesVert && insideHoriz) {
    wpX = actor.x < d.x + d.w / 2 ? minX - 10 : maxX + 10;
    wpY = d.y + d.h / 2;
  }

  const dx = wpX - actor.x;
  const dy = wpY - actor.y;
  const dist = Math.hypot(dx, dy);
  const finalDist = Math.hypot(actor.targetX - actor.x, actor.targetY - actor.y);

  if (finalDist <= 3) {
    actor.x = actor.targetX;
    actor.y = actor.targetY;
    actor.pose = arrivedPose;
    return true;
  }
  if (dist > 0.5) {
    const step = Math.min(dist, speed * dt);
    actor.x += (dx / dist) * step;
    actor.y += (dy / dist) * step;
    if (Math.abs(dx) > 1.5) actor.facingLeft = dx < 0;
    turnActorYaw(actor, Math.atan2(-dx, dy), dt);
  }
  actor.pose = actor.carryProp ? 'carry' : 'walk';
  return false;
}

function turnActorYaw(actor: PixelActor, targetYaw: number, dt: number): void {
  const cur = Number.isFinite(actor.yaw) ? actor.yaw : 0;
  let diff = targetYaw - cur;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  actor.yaw = cur + diff * Math.min(1, dt * 12);
}
