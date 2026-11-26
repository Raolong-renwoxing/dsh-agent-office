import type {
  AgentBotState,
  ApprovalGateState,
  BotPhase,
  BotShape,
  CompactionState,
  FactorySnapshot,
  FoundryEvent,
  FoundryEventType,
  LiveBackgroundJob,
  LiveQuestItem,
  PacketVisual,
  PortalState,
  SectorState,
  ToolCategory,
  ToolFlight,
} from './types.ts';

const WORKER_SHAPES: readonly BotShape[] = ['triangle', 'diamond', 'square', 'pentagon'];

const KNOWN_EVENT_SET = new Set<string>([
  'turn/start',
  'turn/end',
  'step/start',
  'step/end',
  'user/message',
  'assistant/message',
  'assistant/attempt',
  'tool/call',
  'tool/result',
  'tool/ptc-dispatch-start',
  'tool/ptc-dispatch',
  'command/run',
  'command/done',
  'approval/asked',
  'approval/decided',
  'compaction/start',
  'compaction/prune',
  'compaction/summary',
  'compaction/end',
  'llm/retry-started',
  'llm/retry',
  'subagent/descriptor',
  'subagent/start',
  'subagent/end',
  'team/member',
  'team/task',
  'team/message/queued',
  'team/message/delivered',
  'tool-workflow/run-start',
  'tool-workflow/agent-start',
  'tool-workflow/agent-end',
  'tool-workflow/run-end',
  'todo/write',
  'job/registered',
  'job/settled',
  'goal/change',
  'workspace/changes',
  'deliverables/presented',
  'request/header',
  'request/context',
  'model/selection',
  'plan/mode',
  'agent/error',
]);

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function asString(v: unknown, maxLen = 240): string | undefined {
  if (typeof v !== 'string') return undefined;
  const trimmed = v.trim();
  return trimmed ? trimmed.slice(0, maxLen) : undefined;
}

function asNumber(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

/**
 * Safely parse DSH raw `tool/call` `arguments`, which is stored verbatim as a JSON string
 * in `@deepseek-ai/dsh-session`.
 */
function parseArgsObject(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // Fall through to partial regex extraction when JSON is incomplete
      }
    }
  }
  return {};
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function classifyTool(toolName: string): {
  category: ToolCategory;
  portalId?: string;
  portalLabel?: string;
} {
  const lower = toolName.toLowerCase();
  if (lower.startsWith('mcp__')) {
    const parts = toolName.split('__');
    const server = parts[1] || 'mcp';
    return { category: 'mcp', portalId: `mcp:${server}`, portalLabel: server };
  }
  if (lower.includes('todo') || lower.includes('team_task') || lower.includes('task_update') || lower.includes('task_create')) {
    return { category: 'quest' };
  }
  if (lower.includes('job') || lower.includes('background') || lower.includes('daemon')) {
    return { category: 'job' };
  }
  if (
    lower.includes('read') ||
    lower.includes('list') ||
    lower.includes('find') ||
    lower.includes('grep') ||
    lower.includes('search_file') ||
    lower.includes('glob') ||
    lower.includes('view') ||
    lower.includes('outline')
  ) {
    return { category: 'fs_read' };
  }
  if (
    lower.includes('write') ||
    lower.includes('edit') ||
    lower.includes('replace') ||
    lower.includes('patch') ||
    lower.includes('mkdir') ||
    lower.includes('delete') ||
    lower.includes('create_file') ||
    lower.includes('multi_replace')
  ) {
    return { category: 'fs_write' };
  }
  if (
    lower.includes('bash') ||
    lower.includes('pwsh') ||
    lower.includes('shell') ||
    lower.includes('command') ||
    lower.includes('terminal') ||
    lower.includes('exec')
  ) {
    return { category: 'shell', portalId: 'station:shell', portalLabel: '算力终端' };
  }
  if (
    lower.includes('web') ||
    lower.includes('fetch') ||
    lower.includes('browser') ||
    lower.includes('http') ||
    lower.includes('search')
  ) {
    return { category: 'web', portalId: 'station:web', portalLabel: '全网检索' };
  }
  if (
    lower.includes('subagent') ||
    lower.includes('agent') ||
    lower.includes('team') ||
    lower.includes('workflow')
  ) {
    return { category: 'subagent' };
  }
  if (lower.includes('deliver') || lower.includes('present')) {
    return { category: 'deliverable', portalId: 'station:deliverable', portalLabel: '发布展台' };
  }
  return { category: 'other' };
}

export function extractFilePath(args: unknown): string | undefined {
  const rec = parseArgsObject(args);
  for (const key of [
    'path',
    'filePath',
    'file_path',
    'target',
    'targetFile',
    'TargetFile',
    'AbsolutePath',
    'filename',
    'file',
    'dir',
    'directory',
    'SearchPath',
  ]) {
    const val = asString(rec[key], 320);
    if (val) return val;
  }
  if (Array.isArray(rec.paths) && typeof rec.paths[0] === 'string') {
    return asString(rec.paths[0], 320);
  }
  return undefined;
}

export function deriveSectorKey(rawPath?: string): { key: string; label: string } | undefined {
  if (!rawPath) return undefined;
  const normalized = rawPath.replace(/\\/g, '/').replace(/^[a-zA-Z]:\//, '').replace(/^\.?\//, '');
  const segments = normalized.split('/').filter(Boolean);
  if (segments.length === 0) return undefined;
  const anchorIdx = segments.findIndex((s) =>
    ['src', 'lib', 'app', 'packages', 'tests', 'test', 'scripts', 'docs', 'server', 'client'].includes(s),
  );
  const sliced = anchorIdx >= 0 ? segments.slice(anchorIdx) : segments;
  if (sliced.length === 1) {
    const seg = sliced[0];
    if (seg.includes('.')) return { key: 'root', label: 'root/' };
    return { key: seg, label: `${seg}/` };
  }
  if (sliced.length === 2) {
    const first = sliced[0];
    return { key: first, label: `${first}/` };
  }
  const two = `${sliced[0]}/${sliced[1]}`;
  return { key: two, label: `${two}/` };
}

function summarizeArgs(args: unknown): string | undefined {
  const rec = parseArgsObject(args);
  // Prefer high-signal human-readable fields first
  for (const key of ['command', 'CommandLine', 'cmd', 'query', 'Query', 'pattern', 'url', 'path', 'file_path', 'filePath']) {
    const val = asString(rec[key], 140);
    if (val) return val;
  }
  const keys = Object.keys(rec);
  if (keys.length > 0) {
    try {
      return JSON.stringify(rec).slice(0, 140);
    } catch {
      return keys.join(', ').slice(0, 120);
    }
  }
  if (typeof args === 'string' && args.trim()) {
    return args.trim().slice(0, 140);
  }
  return undefined;
}

function extractTextSnippet(data: Record<string, unknown>): string | undefined {
  const direct = asString(data.text) ?? asString(data.snippet) ?? asString(data.summary);
  if (direct) return direct;
  const msg = asRecord(data.message);
  if (typeof msg.content === 'string') return asString(msg.content);
  if (Array.isArray(msg.content)) {
    for (const part of msg.content) {
      const p = asRecord(part);
      const t = asString(p.text) ?? asString(p.thinking);
      if (t) return t;
    }
  }
  if (typeof data.content === 'string') return asString(data.content);
  if (Array.isArray(data.content)) {
    for (const part of data.content) {
      const p = asRecord(part);
      const t = asString(p.text);
      if (t) return t;
    }
  }
  return undefined;
}

function parseTodoItems(rawTodos: unknown): LiveQuestItem[] | undefined {
  if (!Array.isArray(rawTodos)) return undefined;
  const items: LiveQuestItem[] = [];
  for (let i = 0; i < rawTodos.length; i += 1) {
    const rec = asRecord(rawTodos[i]);
    const content = asString(rec.content, 160) ?? asString(rec.title, 160);
    if (!content) continue;
    const statusRaw = asString(rec.status, 24);
    const status: LiveQuestItem['status'] =
      statusRaw === 'completed' || statusRaw === 'in_progress' || statusRaw === 'pending'
        ? statusRaw
        : 'pending';
    items.push({
      id: asString(rec.id, 60) ?? `todo:${i}`,
      title: content,
      status,
      source: 'todo',
    });
  }
  return items;
}

function parseTeamTask(data: Record<string, unknown>): (LiveQuestItem & { deleted?: boolean }) | undefined {
  const taskRec = asRecord(data.task ?? data);
  const id = asString(taskRec.id, 80);
  const title = asString(taskRec.subject, 160) ?? asString(taskRec.title, 160);
  if (!id || !title) return undefined;
  const statusRaw = asString(taskRec.status, 24);
  if (statusRaw === 'deleted') {
    return { id, title, status: 'completed', source: 'team', deleted: true };
  }
  const status: LiveQuestItem['status'] =
    statusRaw === 'completed' || statusRaw === 'in_progress' || statusRaw === 'pending'
      ? statusRaw
      : 'pending';
  return {
    id: `team:${id}`,
    title,
    status,
    ownerLabel: asString(taskRec.ownerName, 40) ?? asString(taskRec.ownerId, 40),
    source: 'team',
  };
}

function parseJobInfo(type: FoundryEventType, data: Record<string, unknown>, at: number): LiveBackgroundJob | undefined {
  if (type !== 'job/registered' && type !== 'job/settled') return undefined;
  const jobId = asString(data.jobId, 80);
  if (!jobId) return undefined;
  const kind = asString(data.kind, 40) ?? 'task';
  const label = asString(data.label, 120) ?? jobId;
  const owner = asString(data.owner, 60);
  const startedAt = asNumber(data.startedAt) ?? at;
  if (type === 'job/registered') {
    return { jobId, kind, label, owner, status: 'running', startedAt };
  }
  const statusRaw = asString(data.status, 24);
  const status: LiveBackgroundJob['status'] =
    statusRaw === 'completed' || statusRaw === 'killed' || statusRaw === 'failed' ? statusRaw : 'completed';
  return {
    jobId,
    kind,
    label,
    owner,
    status,
    startedAt,
    finishedAt: asNumber(data.finishedAt) ?? at,
    detail: asString(data.detail, 140),
  };
}

export interface NormalizeOverrides {
  readonly agentId?: string;
  readonly parentAgentId?: string;
  readonly role?: string;
  readonly sourceSessionId?: string;
}

export function normalizeRawSessionEvent(
  sessionId: string,
  rawEvent: unknown,
  fallbackSeq: number,
  overrides?: NormalizeOverrides,
): FoundryEvent | null {
  const ev = asRecord(rawEvent);
  const rawType = asString(ev.type, 80);
  if (!rawType || !KNOWN_EVENT_SET.has(rawType)) return null;
  const type = rawType as FoundryEventType;
  const seq = asNumber(ev.seq) ?? fallbackSeq;
  const at = asNumber(ev.at) ?? asNumber(ev.timestamp) ?? asNumber(ev.time) ?? Date.now();
  const data = asRecord(ev.data);

  const agentId =
    overrides?.agentId ??
    asString(data.agentId, 80) ??
    asString(data.memberId, 80) ??
    asString(data.subagentId, 80) ??
    asString(asRecord(data.descriptor).id, 80) ??
    (type === 'subagent/start' || type === 'subagent/end' ? asString(data.id, 80) ?? asString(data.runId, 80) : undefined) ??
    'main';
  const parentAgentId =
    overrides?.parentAgentId ??
    asString(data.parentAgentId, 80) ??
    asString(data.parentId, 80) ??
    asString(data.parentSessionId, 80);
  const role =
    overrides?.role ??
    asString(data.role, 60) ??
    asString(asRecord(data.descriptor).role, 60) ??
    asString(data.preset, 60) ??
    (type === 'subagent/start' || type === 'subagent/end' ? asString(data.provider, 60) : undefined) ??
    asString(data.name, 60);

  const msgRec = asRecord(data.message);
  const callId =
    asString(data.callId, 100) ??
    asString(msgRec.toolCallId, 100) ??
    asString(msgRec.callId, 100);

  const toolName =
    asString(data.toolName, 120) ??
    (type === 'tool/call' || type === 'tool/result' || type === 'approval/asked' ? asString(data.name, 120) : undefined) ??
    asString(msgRec.toolName, 120);

  const rawArgs = data.input ?? data.arguments ?? data.args ?? data;
  const parsedArgs = parseArgsObject(rawArgs);
  const filePath = extractFilePath(parsedArgs) ?? asString(data.filePath, 320);
  const sector = deriveSectorKey(filePath);

  const toolClass = toolName ? classifyTool(toolName) : undefined;
  const errRec = asRecord(data.error);
  const reasonRec = asRecord(data.reason);
  const isError =
    data.isError === true ||
    data.ok === false ||
    msgRec.isError === true ||
    Boolean(errRec.code || errRec.message || errRec.reason) ||
    asString(reasonRec.kind) === 'error' ||
    asString(data.stopReason) === 'error';

  const riskRaw = asString(data.riskLevel, 20);
  const riskLevel: FoundryEvent['riskLevel'] =
    riskRaw === 'high' || riskRaw === 'medium' || riskRaw === 'low'
      ? riskRaw
      : toolClass?.category === 'shell'
        ? 'high'
        : 'medium';

  const decisionRaw = asString(data.outcome ?? data.decision, 30);
  const decision: FoundryEvent['decision'] =
    decisionRaw === 'allowed-once' ||
    decisionRaw === 'rejected' ||
    decisionRaw === 'cancelled' ||
    decisionRaw === 'unavailable'
      ? decisionRaw
      : undefined;

  const modelConfig = asRecord(asRecord(data.header).config);
  const model = asString(data.model, 80) ?? asString(modelConfig.model, 80);
  const provider = asString(data.provider, 80) ?? asString(modelConfig.provider, 80);
  const contextWindow = asNumber(data.contextWindow);

  const usageRec = asRecord(data.usage);
  const inputTokens = asNumber(usageRec.inputTokens) ?? asNumber(usageRec.promptTokens);
  const tokenDelta =
    asNumber(data.tokenDelta) ??
    asNumber(usageRec.totalTokens) ??
    (inputTokens !== undefined ? inputTokens + (asNumber(usageRec.outputTokens) ?? 0) : undefined);

  const todoItems =
    type === 'todo/write'
      ? parseTodoItems(data.todos ?? parsedArgs.todos)
      : undefined;
  const teamTask = type === 'team/task' ? parseTeamTask(data) : undefined;
  const jobInfo = parseJobInfo(type, data, at);

  const resultContent =
    typeof msgRec.content === 'string'
      ? msgRec.content
      : Array.isArray(msgRec.content)
        ? asString(asRecord(msgRec.content[0]).text, 160)
        : undefined;

  return {
    id: `${overrides?.sourceSessionId ?? sessionId}:${seq}:${type}`,
    seq,
    sessionId,
    sourceSessionId: overrides?.sourceSessionId,
    type,
    at,
    agentId,
    parentAgentId,
    role,
    callId,
    toolName,
    toolCategory: toolClass?.category,
    filePath,
    sectorKey: sector?.key,
    portalId: toolClass?.portalId,
    ok: !isError,
    summary:
      asString(data.summary, 180) ??
      asString(errRec.reason, 180) ??
      asString(errRec.message, 180) ??
      asString(reasonRec.message, 180) ??
      asString(data.reason, 180),
    snippet: extractTextSnippet(data),
    argsPreview: summarizeArgs(rawArgs),
    resultPreview: asString(data.resultPreview ?? resultContent, 160),
    reason:
      asString(asRecord(data.displayReason).zh, 180) ??
      asString(asRecord(data.displayReason).en, 180) ??
      asString(asRecord(data.displayReason).fallback, 180) ??
      asString(data.reason, 180),
    riskLevel,
    decision,
    prunedCount: asNumber(data.prunedCount) ?? asNumber(data.removedCount),
    tokenDelta,
    inputTokens,
    contextWindow,
    contextPressure: asNumber(data.contextPressure),
    model,
    provider,
    fromAgentId: asString(data.from ?? data.fromAgentId, 80),
    toAgentId: asString(data.to ?? data.toAgentId, 80),
    planMode: typeof data.enabled === 'boolean' ? data.enabled : undefined,
    stopReason: asString(data.stopReason, 40) ?? asString(reasonRec.kind, 40),
    todoItems,
    teamTask,
    jobInfo,
    payload: data,
  };
}

interface MutableBot {
  id: string;
  label: string;
  role: string;
  shape: BotShape;
  colorIndex: number;
  parentId?: string;
  sessionId?: string;
  isMain: boolean;
  phase: BotPhase;
  exited?: boolean;
  exitReason?: string;
  exitedAt?: number;
  activeTools: ToolFlight[];
  recentTools: ToolFlight[];
  streamVelocity: number;
  lastThoughtSnippet: string;
  model?: string;
  provider?: string;
  retryCount: number;
  errorCount: number;
  completedToolsCount: number;
  focusTargetKind?: ToolFlight['targetKind'];
  focusTargetId?: string;
  lastActiveAt: number;
}

interface MutableSector {
  key: string;
  label: string;
  readCount: number;
  writeCount: number;
  activeCount: number;
  heat: number;
  recentFiles: string[];
  lastTouchedAt: number;
}

interface MutablePortal {
  id: string;
  label: string;
  kind: PortalState['kind'];
  callCount: number;
  activeCount: number;
  errorCount: number;
  lastToolName?: string;
  lastCalledAt: number;
}

function makeBotLabel(id: string, role?: string): string {
  if (id === 'main') return '主工程师';
  if (role && role.trim()) {
    const clean = role.trim();
    return clean.length > 14 ? clean.slice(0, 14) : clean;
  }
  const clean = id.replace(/^(subagent|worker|agent)[-_:/]?/i, '');
  return clean ? clean.slice(0, 12) : '工程师';
}

export function foldFoundryState(
  events: readonly FoundryEvent[],
  options?: {
    sessionId?: string;
    title?: string;
    livePulse?: {
      agentId: string;
      velocity: number;
      phase: 'thinking' | 'streaming' | 'idle';
      snippet: string;
      at: number;
    } | null;
  },
): FactorySnapshot {
  const sessionId = options?.sessionId ?? events[0]?.sessionId ?? 'live-studio';
  let title = options?.title ?? '硅谷 AI 工作室';

  const bots = new Map<string, MutableBot>();
  const sectors = new Map<string, MutableSector>();
  const portals = new Map<string, MutablePortal>();
  const activeFlightsByCallId = new Map<string, ToolFlight>();
  const recentFlights: ToolFlight[] = [];
  const packets: PacketVisual[] = [];
  const jobsMap = new Map<string, LiveBackgroundJob>();
  let todoList: LiveQuestItem[] = [];
  const teamTasksMap = new Map<string, LiveQuestItem>();

  let activeTurn = 0;
  let activeStep = 0;
  let turnOpen = false;
  let planMode = false;
  let turns = 0;
  let steps = 0;
  let toolCalls = 0;
  let parallelPeak = 0;
  let errors = 0;
  let retries = 0;
  let totalTokens = 0;
  let deliverables = 0;
  let streamVelocity = 0;
  let lastEventAt = 0;
  let lastEventType: FoundryEventType | undefined;
  let lastHeadline = '工作室静候新任务';

  let approvalGate: ApprovalGateState = {
    pending: false,
    riskLevel: 'medium',
  };

  let compaction: CompactionState = {
    active: false,
    phase: 'idle',
    prunedCount: 0,
    usedTokens: 0,
    contextWindow: undefined,
    contextPressure: 0,
    compactionCount: 0,
  };

  const ensureBot = (
    id: string,
    at: number,
    meta?: { role?: string; parentId?: string; model?: string; provider?: string; sessionId?: string },
  ): MutableBot => {
    let bot = bots.get(id);
    if (!bot) {
      const isMain = id === 'main';
      const idx = isMain ? 0 : (bots.size % WORKER_SHAPES.length) + 1;
      bot = {
        id,
        label: makeBotLabel(id, meta?.role),
        role: meta?.role || (isMain ? '主工程师' : '子智能体'),
        shape: isMain ? 'hexagon' : WORKER_SHAPES[(idx - 1) % WORKER_SHAPES.length],
        colorIndex: isMain ? 0 : (hashString(id) % 5) + 1,
        parentId: meta?.parentId ?? (isMain ? undefined : 'main'),
        sessionId: meta?.sessionId,
        isMain,
        phase: 'idle',
        activeTools: [],
        recentTools: [],
        streamVelocity: 0,
        lastThoughtSnippet: '',
        model: meta?.model,
        provider: meta?.provider,
        retryCount: 0,
        errorCount: 0,
        completedToolsCount: 0,
        lastActiveAt: at,
      };
      bots.set(id, bot);
    } else {
      if (meta?.role && bot.role === '子智能体') {
        bot.role = meta.role;
        bot.label = makeBotLabel(id, meta.role);
      }
      if (meta?.parentId && !bot.parentId && !bot.isMain) bot.parentId = meta.parentId;
      if (meta?.sessionId && !bot.sessionId) bot.sessionId = meta.sessionId;
      if (meta?.model) bot.model = meta.model;
      if (meta?.provider) bot.provider = meta.provider;
      bot.lastActiveAt = Math.max(bot.lastActiveAt, at);
    }
    return bot;
  };

  const ensureSector = (key: string, label: string, at: number): MutableSector => {
    let sec = sectors.get(key);
    if (!sec) {
      sec = {
        key,
        label,
        readCount: 0,
        writeCount: 0,
        activeCount: 0,
        heat: 0,
        recentFiles: [],
        lastTouchedAt: at,
      };
      sectors.set(key, sec);
    }
    return sec;
  };

  const ensurePortal = (id: string, label: string, kind: PortalState['kind'], at: number): MutablePortal => {
    let p = portals.get(id);
    if (!p) {
      p = { id, label, kind, callCount: 0, activeCount: 0, errorCount: 0, lastCalledAt: at };
      portals.set(id, p);
    }
    return p;
  };

  ensureBot('main', events[0]?.at ?? 0, { role: '主工程师', sessionId });

  for (const ev of events) {
    lastEventAt = Math.max(lastEventAt, ev.at);
    lastEventType = ev.type;
    const aid = ev.agentId || 'main';
    const bot = ensureBot(aid, ev.at, {
      role: ev.role,
      parentId: ev.parentAgentId,
      model: ev.model,
      provider: ev.provider,
      sessionId: ev.sourceSessionId,
    });

    if (ev.contextWindow && ev.contextWindow > 0) {
      compaction = { ...compaction, contextWindow: ev.contextWindow };
    }
    if (ev.inputTokens !== undefined && ev.inputTokens >= 0) {
      const ratio = compaction.contextWindow
        ? Math.min(0.99, ev.inputTokens / compaction.contextWindow)
        : Math.min(0.95, ev.inputTokens / 128_000);
      compaction = {
        ...compaction,
        usedTokens: ev.inputTokens,
        contextPressure: Math.max(compaction.contextPressure * 0.35, ratio),
      };
    }
    if (ev.tokenDelta && ev.tokenDelta > 0) {
      totalTokens += ev.tokenDelta;
      if (ev.inputTokens === undefined) {
        const denom = compaction.contextWindow ?? 128_000;
        const used = compaction.usedTokens + ev.tokenDelta;
        compaction = {
          ...compaction,
          usedTokens: used,
          contextPressure: Math.min(0.98, used / denom),
        };
      }
    }
    if (ev.contextPressure !== undefined) {
      compaction = {
        ...compaction,
        contextPressure: Math.max(0, Math.min(1, ev.contextPressure)),
      };
    }

    switch (ev.type) {
      case 'turn/start': {
        activeTurn += 1;
        turns += 1;
        if (aid === 'main') turnOpen = true;
        bot.phase = 'thinking';
        bot.exited = false;
        streamVelocity = 16;
        lastHeadline = `第 ${activeTurn} 轮委托启动`;
        break;
      }

      case 'turn/end': {
        if (aid === 'main') turnOpen = false;
        bot.phase = ev.ok === false ? 'error' : 'completed';
        bot.streamVelocity = 0;
        if (aid === 'main') streamVelocity = 0;
        if (ev.ok === false) errors += 1;
        lastHeadline =
          ev.ok === false
            ? `委托异常中止：${ev.summary || ev.stopReason || '未知错误'}`
            : `第 ${activeTurn || 1} 轮委托圆满达成`;
        break;
      }

      case 'step/start': {
        activeStep += 1;
        steps += 1;
        if (bot.phase !== 'tooling' && bot.phase !== 'awaiting_approval') {
          bot.phase = 'thinking';
        }
        bot.streamVelocity = 24;
        if (aid === 'main') streamVelocity = 24;
        break;
      }

      case 'step/end': {
        if (bot.activeTools.length === 0 && bot.phase !== 'awaiting_approval') {
          bot.phase = 'thinking';
        }
        break;
      }

      case 'user/message': {
        if (ev.snippet) {
          if (title === '硅谷 AI 工作室' || title === '智体工坊' || title.startsWith('Session ')) {
            title = ev.snippet.slice(0, 36);
          }
          lastHeadline = `新需求：${ev.snippet.slice(0, 48)}`;
        }
        bot.phase = 'thinking';
        break;
      }

      case 'assistant/message': {
        if (ev.snippet) bot.lastThoughtSnippet = ev.snippet.slice(0, 180);
        if (bot.activeTools.length === 0 && !approvalGate.pending) {
          bot.phase = 'streaming';
          bot.streamVelocity = 42;
          if (aid === 'main') streamVelocity = 42;
        }
        break;
      }

      case 'tool/call':
      case 'command/run': {
        toolCalls += 1;
        const callId = ev.callId || `call:${ev.seq}`;
        const tName = ev.toolName || (ev.type === 'command/run' ? 'terminal' : 'tool');
        const cls = ev.toolCategory ? { category: ev.toolCategory, portalId: ev.portalId } : classifyTool(tName);
        const cat = cls.category;

        let targetKind: ToolFlight['targetKind'] = 'cortex';
        let targetId = 'cortex';

        if (cat === 'fs_read' || cat === 'fs_write') {
          const secInfo = deriveSectorKey(ev.filePath) ?? {
            key: ev.sectorKey || 'workspace',
            label: `${ev.sectorKey || 'workspace'}/`,
          };
          const sec = ensureSector(secInfo.key, secInfo.label, ev.at);
          sec.activeCount += 1;
          sec.heat = Math.min(1, sec.heat + 0.32);
          sec.lastTouchedAt = ev.at;
          if (cat === 'fs_read') sec.readCount += 1;
          else sec.writeCount += 1;
          if (ev.filePath) {
            const base = ev.filePath.replace(/\\/g, '/').split('/').pop() || ev.filePath;
            sec.recentFiles = [base, ...sec.recentFiles.filter((f) => f !== base)].slice(0, 5);
          }
          targetKind = 'sector';
          targetId = sec.key;
        } else if (cat === 'quest') {
          targetKind = 'quest';
          targetId = 'station:quest';
        } else if (cat === 'job') {
          targetKind = 'job';
          targetId = 'station:job';
        } else if (cat === 'shell') {
          const p = ensurePortal('station:shell', '算力终端', 'shell', ev.at);
          p.callCount += 1;
          p.activeCount += 1;
          p.lastToolName = tName;
          p.lastCalledAt = ev.at;
          targetKind = 'shell';
          targetId = p.id;
        } else if (cat === 'web') {
          const p = ensurePortal('station:web', '全网检索', 'web', ev.at);
          p.callCount += 1;
          p.activeCount += 1;
          p.lastToolName = tName;
          p.lastCalledAt = ev.at;
          targetKind = 'web';
          targetId = p.id;
        } else if (cat === 'mcp') {
          const pid = ev.portalId || `mcp:${tName.split('__')[1] || 'ext'}`;
          const plabel = pid.replace(/^mcp:/, '').toUpperCase();
          const p = ensurePortal(pid, plabel, 'mcp', ev.at);
          p.callCount += 1;
          p.activeCount += 1;
          p.lastToolName = tName;
          p.lastCalledAt = ev.at;
          targetKind = 'portal';
          targetId = p.id;
        } else if (cat === 'deliverable') {
          const p = ensurePortal('station:deliverable', '发布展台', 'deliverable', ev.at);
          p.callCount += 1;
          p.activeCount += 1;
          p.lastToolName = tName;
          p.lastCalledAt = ev.at;
          targetKind = 'deliverable';
          targetId = p.id;
        }

        const flight: ToolFlight = {
          callId,
          agentId: bot.id,
          toolName: tName,
          category: cat,
          targetKind,
          targetId,
          startedAt: ev.at,
          filePath: ev.filePath,
          argsPreview: ev.argsPreview,
        };
        activeFlightsByCallId.set(callId, flight);
        bot.activeTools = [...bot.activeTools.filter((f) => f.callId !== callId), flight];
        bot.phase = 'tooling';
        bot.focusTargetKind = targetKind;
        bot.focusTargetId = targetId;
        parallelPeak = Math.max(parallelPeak, activeFlightsByCallId.size);
        lastHeadline = `${bot.label} · 正在执行 ${tName}`;
        break;
      }

      case 'tool/result':
      case 'command/done': {
        const callId = ev.callId || '';
        let existing = callId ? activeFlightsByCallId.get(callId) : undefined;
        if (!existing && bot.activeTools.length > 0) {
          existing = bot.activeTools[0];
        }
        const ok = ev.ok !== false;
        if (!ok) {
          errors += 1;
          bot.errorCount += 1;
        }

        if (existing) {
          activeFlightsByCallId.delete(existing.callId);
          const finished: ToolFlight = {
            ...existing,
            endedAt: ev.at,
            ok,
            resultPreview: ev.resultPreview || ev.summary,
          };
          bot.activeTools = bot.activeTools.filter((f) => f.callId !== existing.callId);
          bot.recentTools = [finished, ...bot.recentTools].slice(0, 8);
          bot.completedToolsCount += 1;
          recentFlights.unshift(finished);
          if (recentFlights.length > 24) recentFlights.pop();

          if (existing.targetKind === 'sector') {
            const sec = sectors.get(existing.targetId);
            if (sec) sec.activeCount = Math.max(0, sec.activeCount - 1);
          } else if (
            existing.targetKind === 'shell' ||
            existing.targetKind === 'web' ||
            existing.targetKind === 'portal' ||
            existing.targetKind === 'deliverable'
          ) {
            const p = portals.get(existing.targetId);
            if (p) {
              p.activeCount = Math.max(0, p.activeCount - 1);
              if (!ok) p.errorCount += 1;
            }
          }
        }

        if (bot.activeTools.length === 0 && bot.phase !== 'awaiting_approval') {
          bot.phase = ok ? 'thinking' : 'error';
          bot.focusTargetKind = undefined;
          bot.focusTargetId = undefined;
        }
        break;
      }

      case 'approval/asked': {
        approvalGate = {
          pending: true,
          callId: ev.callId,
          agentId: bot.id,
          toolName: ev.toolName || '高危操作',
          reason: ev.reason || ev.summary || '需要人类确认后方可继续',
          commandPreview: ev.argsPreview,
          riskLevel: ev.riskLevel || 'high',
          askedAt: ev.at,
        };
        bot.phase = 'awaiting_approval';
        lastHeadline = `安全闸机待审：${approvalGate.toolName}`;
        break;
      }

      case 'approval/decided': {
        const outcome = ev.decision || (ev.ok === false ? 'rejected' : 'allowed-once');
        approvalGate = {
          ...approvalGate,
          pending: false,
          decidedOutcome: outcome,
          decidedAt: ev.at,
        };
        bot.phase = outcome === 'allowed-once' ? (bot.activeTools.length > 0 ? 'tooling' : 'thinking') : 'error';
        lastHeadline = outcome === 'allowed-once' ? '安全闸机已放行' : `安全闸机已拦截 (${outcome})`;
        break;
      }

      case 'compaction/start': {
        compaction = { ...compaction, active: true, phase: 'starting', contextPressure: Math.max(compaction.contextPressure, 0.78) };
        bot.phase = 'compacting';
        lastHeadline = '正在启动上下文记忆压缩';
        break;
      }

      case 'compaction/prune': {
        compaction = {
          ...compaction,
          active: true,
          phase: 'pruning',
          prunedCount: compaction.prunedCount + (ev.prunedCount ?? 1),
          contextPressure: Math.max(0.32, compaction.contextPressure * 0.65),
        };
        bot.phase = 'compacting';
        break;
      }

      case 'compaction/summary': {
        compaction = {
          ...compaction,
          active: true,
          phase: 'summarizing',
          summarySnippet: ev.snippet || ev.summary,
          contextPressure: Math.max(0.24, compaction.contextPressure * 0.55),
        };
        break;
      }

      case 'compaction/end': {
        compaction = {
          ...compaction,
          active: false,
          phase: 'done',
          compactionCount: compaction.compactionCount + 1,
          usedTokens: Math.round(compaction.usedTokens * 0.35),
          contextPressure: Math.max(0.16, compaction.contextPressure * 0.38),
          lastCompactedAt: ev.at,
        };
        if (bot.phase === 'compacting') bot.phase = 'thinking';
        lastHeadline = '上下文压缩完成，压制出浓缩记忆晶块';
        break;
      }

      case 'llm/retry-started':
      case 'llm/retry': {
        retries += 1;
        bot.retryCount += 1;
        bot.phase = 'retrying';
        lastHeadline = `模型请求抖动，正在第 ${bot.retryCount} 次重试`;
        break;
      }

      case 'subagent/descriptor':
      case 'subagent/start':
      case 'team/member':
      case 'tool-workflow/agent-start': {
        const subBot = ensureBot(aid, ev.at, {
          role: ev.role || '子智能体',
          parentId: ev.parentAgentId || 'main',
          model: ev.model,
          provider: ev.provider,
          sessionId: ev.sourceSessionId,
        });
        subBot.exited = false;
        subBot.phase = 'thinking';
        lastHeadline = `${subBot.label} 加入工作室协作`;
        break;
      }

      case 'subagent/end':
      case 'tool-workflow/agent-end': {
        const subBot = bots.get(aid);
        if (subBot && !subBot.isMain) {
          subBot.phase = ev.ok === false ? 'error' : 'completed';
          subBot.activeTools = [];
          subBot.exited = true;
          subBot.exitReason = ev.stopReason || (ev.ok === false ? 'error' : 'completed');
          subBot.exitedAt = ev.at;
          packets.unshift({
            id: `handoff:${ev.seq}:${subBot.id}`,
            kind: 'handoff',
            fromId: subBot.id,
            toId: subBot.parentId || 'main',
            label: ev.ok === false ? '异常回报' : '交付成果文档',
            at: ev.at,
            delivered: true,
          });
          if (packets.length > 16) packets.pop();
          lastHeadline = `${subBot.label} 完成任务并同步成果`;
        }
        break;
      }

      case 'team/message/queued':
      case 'team/message/delivered': {
        const fromId = ev.fromAgentId || aid;
        const toId = ev.toAgentId || 'main';
        ensureBot(fromId, ev.at);
        ensureBot(toId, ev.at);
        packets.unshift({
          id: `pkt:${ev.seq}`,
          kind: 'team',
          fromId,
          toId,
          label: ev.summary || ev.snippet || '协作同步',
          at: ev.at,
          delivered: ev.type === 'team/message/delivered',
        });
        if (packets.length > 16) packets.pop();
        lastHeadline = `${makeBotLabel(fromId)} → ${makeBotLabel(toId)} 同步协作消息`;
        break;
      }

      case 'todo/write': {
        if (ev.todoItems) {
          todoList = [...ev.todoItems];
          const done = todoList.filter((t) => t.status === 'completed').length;
          lastHeadline = `委托清单已更新 (${done}/${todoList.length})`;
        }
        break;
      }

      case 'team/task': {
        if (ev.teamTask) {
          if (ev.teamTask.deleted) {
            teamTasksMap.delete(ev.teamTask.id);
          } else {
            teamTasksMap.set(ev.teamTask.id, {
              id: ev.teamTask.id,
              title: ev.teamTask.title,
              status: ev.teamTask.status,
              ownerLabel: ev.teamTask.ownerLabel,
              source: 'team',
            });
          }
          lastHeadline = `协作任务板更新：${ev.teamTask.title}`;
        }
        break;
      }

      case 'job/registered':
      case 'job/settled': {
        if (ev.jobInfo) {
          jobsMap.set(ev.jobInfo.jobId, ev.jobInfo);
          lastHeadline =
            ev.type === 'job/registered'
              ? `后台机柜启动任务：${ev.jobInfo.label}`
              : `后台任务结算：${ev.jobInfo.label}`;
        }
        break;
      }

      case 'deliverables/presented': {
        deliverables += 1;
        const p = ensurePortal('station:deliverable', '发布展台', 'deliverable', ev.at);
        p.callCount += 1;
        p.lastCalledAt = ev.at;
        lastHeadline = ev.summary || '发布成果已送达展台';
        break;
      }

      case 'request/header':
      case 'request/context':
      case 'model/selection': {
        if (ev.model) bot.model = ev.model;
        if (ev.provider) bot.provider = ev.provider;
        break;
      }

      case 'plan/mode': {
        planMode = Boolean(ev.planMode);
        break;
      }

      case 'agent/error': {
        errors += 1;
        bot.errorCount += 1;
        bot.phase = 'error';
        lastHeadline = `运行异常：${ev.summary || '请检查对话详情'}`;
        break;
      }

      default:
        break;
    }
  }

  // Apply real-time 60fps LLM assistant stream pulse (zero lag before `assistant/message` commits)
  if (options?.livePulse) {
    const lp = options.livePulse;
    const bot = bots.get(lp.agentId) ?? bots.get('main');
    if (bot) {
      if (lp.snippet) bot.lastThoughtSnippet = lp.snippet.slice(0, 180);
      if (lp.phase === 'thinking' || lp.phase === 'streaming') {
        if (bot.activeTools.length === 0 && !approvalGate.pending && !compaction.active) {
          bot.phase = lp.phase;
        }
        bot.streamVelocity = lp.velocity;
        streamVelocity = Math.max(streamVelocity, lp.velocity);
      } else if (lp.phase === 'idle') {
        bot.streamVelocity = 0;
      }
    }
  }

  // Merge Todo list + Team task board into unified live Quest list
  const questItems: LiveQuestItem[] = [
    ...todoList,
    ...Array.from(teamTasksMap.values()),
  ];

  const todoProgress =
    questItems.length > 0
      ? {
          total: questItems.length,
          done: questItems.filter((q) => q.status === 'completed').length,
          inProgress: questItems.filter((q) => q.status === 'in_progress').length,
          activeTitle:
            questItems.find((q) => q.status === 'in_progress')?.title ??
            questItems.find((q) => q.status === 'pending')?.title,
        }
      : undefined;

  const jobs = Array.from(jobsMap.values()).sort((a, b) => {
    const aRun = a.status === 'running' ? 1 : 0;
    const bRun = b.status === 'running' ? 1 : 0;
    return bRun - aRun || b.startedAt - a.startedAt;
  });

  const activeFlights = Array.from(activeFlightsByCallId.values());

  const botList: AgentBotState[] = Array.from(bots.values()).map((b) => ({
    ...b,
    activeTools: [...b.activeTools],
    recentTools: [...b.recentTools],
  }));

  const isRunning =
    turnOpen ||
    activeFlights.length > 0 ||
    approvalGate.pending ||
    compaction.active ||
    streamVelocity > 0 ||
    botList.some(
      (b) =>
        !b.exited &&
        (b.phase === 'thinking' ||
          b.phase === 'streaming' ||
          b.phase === 'tooling' ||
          b.phase === 'compacting' ||
          b.phase === 'retrying'),
    );

  return {
    sessionId,
    title,
    activeTurn,
    activeStep,
    isRunning,
    planMode,
    bots: botList,
    sectors: Array.from(sectors.values()).sort((a, b) => b.lastTouchedAt - a.lastTouchedAt),
    portals: Array.from(portals.values()).sort((a, b) => b.lastCalledAt - a.lastCalledAt),
    activeFlights,
    recentFlights,
    questItems,
    jobs,
    approvalGate,
    compaction,
    packets,
    kpis: {
      turns,
      steps,
      toolCalls,
      parallelPeak,
      errors,
      retries,
      totalTokens,
      deliverables,
    },
    todoProgress,
    streamVelocity,
    lastEventAt,
    lastEventType,
    lastHeadline,
  };
}
