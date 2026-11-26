/**
 * Agent Foundry — DSH Live-Only Host Plugin (`index.js`).
 *
 * Pure real-time observer: zero historical cold replay, zero mock scenarios.
 * Subscribes to live DSH runtime events (`session/created`, `session/event`, `session/disposed`,
 * `subagent/start`, `subagent/end`, `agent/assistant-stream`, `agent/status`, `agent/error`),
 * merges child subagent sessions (`header.origin === 'subagent'`, `header.parentSession`) into
 * their root session's live guild tree, and streams incremental frames via SSE.
 *
 * Authenticated Host HTTP + SSE routes via `ctx.webServer`:
 *   GET /agent-foundry/health
 *   GET /agent-foundry/sessions
 *   GET /agent-foundry/stream
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { normalizeRawSessionEvent } from '../shared/fold.ts';
import type { FoundryEvent, LiveStreamPulse, SessionSummaryItem } from '../shared/types.ts';

export interface HostConfig {
  api?: boolean;
  maxEventsPerSession?: number;
  streamPulseIntervalMs?: number;
}

interface ResolvedConfig {
  api: boolean;
  maxEventsPerSession: number;
  streamPulseIntervalMs: number;
}

interface ChildLineage {
  rootId: string;
  parentId: string;
  role?: string;
}

interface SessionBuffer {
  summary: SessionSummaryItem;
  events: FoundryEvent[];
  nextSeq: number;
  activeCallIds: Set<string>;
  activeAgentIds: Set<string>;
}

interface PulseAccumulator {
  lastSentAt: number;
  timer?: ReturnType<typeof setTimeout>;
  chunkCountSinceSent: number;
  latestSnippet: string;
  phase: 'thinking' | 'streaming' | 'idle';
  rootSessionId: string;
  agentId: string;
}

function resolveConfig(raw: HostConfig = {}): ResolvedConfig {
  return {
    api: raw.api !== false,
    maxEventsPerSession:
      typeof raw.maxEventsPerSession === 'number' && raw.maxEventsPerSession >= 100
        ? Math.floor(raw.maxEventsPerSession)
        : 2500,
    streamPulseIntervalMs:
      typeof raw.streamPulseIntervalMs === 'number' && raw.streamPulseIntervalMs >= 30
        ? Math.floor(raw.streamPulseIntervalMs)
        : 75,
  };
}

function safeCall<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch {
    return undefined;
  }
}

function safeGet(ctx: any, key: string): any {
  try {
    const val = ctx?.[key];
    if (val !== undefined) return val;
  } catch {
    // Optional service may not be injected directly on ctx
  }
  return safeCall(() => ctx?.get?.(key));
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  if (res.headersSent || res.writableEnded) return;
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

function extractStreamText(chunk: unknown): { kind: 'thinking' | 'streaming'; text: string } | null {
  if (!chunk || typeof chunk !== 'object') return null;
  const c = chunk as Record<string, unknown>;
  if (typeof c.thinking === 'string' && c.thinking) {
    return { kind: 'thinking', text: c.thinking };
  }
  if (typeof c.reasoning === 'string' && c.reasoning) {
    return { kind: 'thinking', text: c.reasoning };
  }
  if (typeof c.delta === 'string' && c.delta) {
    return {
      kind: c.type === 'thinking' || c.type === 'reasoning' ? 'thinking' : 'streaming',
      text: c.delta,
    };
  }
  if (typeof c.text === 'string' && c.text) {
    return { kind: 'streaming', text: c.text };
  }
  if (Array.isArray(c.choices)) {
    const first = c.choices[0] as Record<string, unknown> | undefined;
    const delta = first?.delta as Record<string, unknown> | undefined;
    if (typeof delta?.reasoning_content === 'string' && delta.reasoning_content) {
      return { kind: 'thinking', text: delta.reasoning_content };
    }
    if (typeof delta?.content === 'string' && delta.content) {
      return { kind: 'streaming', text: delta.content };
    }
  }
  return null;
}

function sessionDisplayTitle(id: string, header: Record<string, unknown>): string {
  if (typeof header.title === 'string' && header.title.trim()) {
    return header.title.trim();
  }
  if (typeof header.cwd === 'string' && header.cwd.trim()) {
    const seg = header.cwd.replace(/\\/g, '/').split('/').filter(Boolean).pop();
    if (seg) return `${seg} · 实时工坊`;
  }
  return `实时会话 ${id.slice(0, 6)}`;
}

export function apply(ctx: any, rawConfig: HostConfig = {}): void {
  const config = resolveConfig(rawConfig);
  const buffers = new Map<string, SessionBuffer>();
  const childLineage = new Map<string, ChildLineage>();
  const pulseState = new Map<string, PulseAccumulator>();
  const sseClients = new Set<ServerResponse>();

  const broadcastSse = (eventName: string, data: unknown): void => {
    if (sseClients.size === 0) return;
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of sseClients) {
      if (res.writableEnded || res.destroyed) {
        sseClients.delete(res);
        continue;
      }
      try {
        res.write(frame);
      } catch {
        sseClients.delete(res);
      }
    }
  };

  const resolveRootId = (sessionId: string): string => {
    let cur = sessionId;
    const seen = new Set<string>();
    while (childLineage.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      cur = childLineage.get(cur)!.rootId;
    }
    return cur;
  };

  const ensureRootBuffer = (sessionOrId: any): SessionBuffer | undefined => {
    const rawId = typeof sessionOrId === 'string' ? sessionOrId : sessionOrId?.id;
    if (typeof rawId !== 'string' || !rawId) return undefined;
    const rootId = resolveRootId(rawId);
    let buf = buffers.get(rootId);
    if (!buf) {
      const header =
        typeof sessionOrId === 'object' && rootId === rawId && sessionOrId?.header
          ? (sessionOrId.header as Record<string, unknown>)
          : {};
      buf = {
        summary: {
          id: rootId,
          title: sessionDisplayTitle(rootId, header),
          cwd: typeof header.cwd === 'string' ? header.cwd : undefined,
          status: 'idle',
          model: typeof header.model === 'string' ? header.model : undefined,
          activeBotCount: 1,
          activeToolCount: 0,
          eventCount: 0,
          updatedAt: Date.now(),
          isLive: true,
        },
        events: [],
        nextSeq: 1,
        activeCallIds: new Set<string>(),
        activeAgentIds: new Set<string>(['main']),
      };
      buffers.set(rootId, buf);
    }
    return buf;
  };

  const pushEventToBuffer = (buf: SessionBuffer, ev: FoundryEvent): void => {
    const seq = buf.nextSeq;
    buf.nextSeq += 1;
    const stamped: FoundryEvent = {
      ...ev,
      seq,
      id: `${ev.sourceSessionId ?? ev.sessionId}:${seq}:${ev.type}`,
    };

    buf.events.push(stamped);
    if (buf.events.length > config.maxEventsPerSession) {
      buf.events.splice(0, buf.events.length - config.maxEventsPerSession);
    }

    if (stamped.agentId && stamped.agentId !== 'main') {
      if (stamped.type === 'subagent/end' || stamped.type === 'tool-workflow/agent-end') {
        buf.activeAgentIds.delete(stamped.agentId);
      } else {
        buf.activeAgentIds.add(stamped.agentId);
      }
    }

    if ((stamped.type === 'tool/call' || stamped.type === 'command/run') && stamped.callId) {
      buf.activeCallIds.add(stamped.callId);
    } else if ((stamped.type === 'tool/result' || stamped.type === 'command/done') && stamped.callId) {
      buf.activeCallIds.delete(stamped.callId);
    } else if (stamped.type === 'turn/end' && (!stamped.agentId || stamped.agentId === 'main')) {
      buf.activeCallIds.clear();
    }

    const prev = buf.summary;
    let nextStatus = prev.status;
    if (
      stamped.type === 'turn/start' ||
      stamped.type === 'step/start' ||
      stamped.type === 'tool/call' ||
      stamped.type === 'subagent/start'
    ) {
      nextStatus = 'running';
    } else if (stamped.type === 'approval/asked') {
      nextStatus = 'awaiting_approval';
    } else if (stamped.type === 'approval/decided') {
      nextStatus = 'running';
    } else if (stamped.type === 'turn/end' && (!stamped.agentId || stamped.agentId === 'main')) {
      nextStatus = stamped.ok === false ? 'error' : 'idle';
    } else if (stamped.type === 'agent/error') {
      nextStatus = 'error';
    }

    const isGenericTitle = prev.title.startsWith('实时会话 ') || prev.title.endsWith(' · 实时工坊');
    const nextTitle =
      stamped.type === 'user/message' && stamped.snippet && isGenericTitle
        ? stamped.snippet.slice(0, 36)
        : prev.title;

    buf.summary = {
      ...prev,
      title: nextTitle,
      status: nextStatus,
      model: stamped.model ?? prev.model,
      activeBotCount: Math.max(1, buf.activeAgentIds.size),
      activeToolCount: buf.activeCallIds.size,
      eventCount: buf.events.length,
      updatedAt: stamped.at,
      isLive: true,
    };

    broadcastSse('foundry', {
      type: 'event',
      sessionId: buf.summary.id,
      event: stamped,
      summary: buf.summary,
    });
  };

  const registerSession = (session: any): void => {
    const id = typeof session === 'string' ? session : session?.id;
    if (typeof id !== 'string' || !id) return;
    const header = (typeof session === 'object' && session?.header) || {};
    const parentId = typeof header.parentSession === 'string' ? header.parentSession : undefined;
    const isSubagent = header.origin === 'subagent' && Boolean(parentId);

    if (isSubagent && parentId) {
      const rootId = resolveRootId(parentId);
      const role = typeof header.agentPreset === 'string' && header.agentPreset.trim() ? header.agentPreset.trim() : '子智能体';
      childLineage.set(id, { rootId, parentId, role });
      const rootBuf = ensureRootBuffer(rootId);
      if (rootBuf) {
        pushEventToBuffer(rootBuf, {
          id: `${id}:0:subagent/start`,
          seq: rootBuf.nextSeq,
          sessionId: rootId,
          sourceSessionId: id,
          type: 'subagent/start',
          at: Date.now(),
          agentId: id,
          parentAgentId: parentId === rootId ? 'main' : parentId,
          role,
          summary: `${role} 推门入驻工坊`,
        });
      }
      return;
    }

    const buf = ensureRootBuffer(session);
    if (buf) {
      broadcastSse('foundry', { type: 'session', summary: buf.summary });
    }
  };

  // Seed already-live resident sessions if plugin mounts after DSH startup
  const existingSessions = safeCall(() => {
    const svc = safeGet(ctx, 'sessions');
    if (svc && typeof svc.values === 'function') return Array.from(svc.values());
    return [];
  });
  if (Array.isArray(existingSessions)) {
    for (const s of existingSessions) {
      safeCall(() => registerSession(s));
    }
  }

  // ---- Pure Live DSH Cordis Event Subscriptions ----

  const unsubs: Array<() => void> = [];
  const listen = (event: string, fn: (...args: any[]) => void) => {
    if (typeof ctx?.on !== 'function') return;
    try {
      const dispose = ctx.on(event, fn);
      if (typeof dispose === 'function') unsubs.push(dispose);
    } catch {
      // Optional event hooks must never fail plugin startup
    }
  };

  listen('session/created', (session: any) => {
    try {
      registerSession(session);
    } catch {
      // Observation must remain completely isolated
    }
  });

  listen('session/disposed', (session: any) => {
    try {
      const id = typeof session === 'string' ? session : session?.id;
      if (typeof id !== 'string') return;
      const lineage = childLineage.get(id);
      if (lineage) {
        const rootBuf = buffers.get(lineage.rootId);
        if (rootBuf && rootBuf.activeAgentIds.has(id)) {
          pushEventToBuffer(rootBuf, {
            id: `${id}:0:subagent/end`,
            seq: rootBuf.nextSeq,
            sessionId: lineage.rootId,
            sourceSessionId: id,
            type: 'subagent/end',
            at: Date.now(),
            agentId: id,
            parentAgentId: lineage.parentId === lineage.rootId ? 'main' : lineage.parentId,
            role: lineage.role,
            ok: true,
            stopReason: 'completed',
          });
        }
        childLineage.delete(id);
        return;
      }
      const buf = buffers.get(id);
      if (buf) {
        buf.summary = { ...buf.summary, isLive: false, status: 'idle', activeToolCount: 0 };
        broadcastSse('foundry', { type: 'session', summary: buf.summary });
      }
    } catch {
      // Never disturb host shutdown
    }
  });

  listen('subagent/start', (info: any) => {
    try {
      const parentId = typeof info?.parentSessionId === 'string' ? info.parentSessionId : undefined;
      const childId = typeof info?.id === 'string' ? info.id : typeof info?.runId === 'string' ? info.runId : undefined;
      if (!parentId || !childId) return;
      const rootId = resolveRootId(parentId);
      const role = typeof info?.provider === 'string' && info.provider ? info.provider : '子智能体';
      childLineage.set(childId, { rootId, parentId, role });
      const rootBuf = ensureRootBuffer(rootId);
      if (!rootBuf) return;
      // Avoid duplicating if session/created already registered this child
      if (rootBuf.activeAgentIds.has(childId)) return;
      pushEventToBuffer(rootBuf, {
        id: `${childId}:0:subagent/start`,
        seq: rootBuf.nextSeq,
        sessionId: rootId,
        sourceSessionId: childId,
        type: 'subagent/start',
        at: Date.now(),
        agentId: childId,
        parentAgentId: parentId === rootId ? 'main' : parentId,
        role,
        provider: typeof info?.provider === 'string' ? info.provider : undefined,
      });
    } catch {
      // ignore
    }
  });

  listen('subagent/end', (info: any) => {
    try {
      const parentId = typeof info?.parentSessionId === 'string' ? info.parentSessionId : undefined;
      const childId = typeof info?.id === 'string' ? info.id : typeof info?.runId === 'string' ? info.runId : undefined;
      if (!childId) return;
      const lineage = childLineage.get(childId);
      const rootId = lineage?.rootId ?? (parentId ? resolveRootId(parentId) : undefined);
      if (!rootId) return;
      const rootBuf = buffers.get(rootId);
      if (!rootBuf) return;
      const stopReason = typeof info?.stopReason === 'string' ? info.stopReason : 'completed';
      pushEventToBuffer(rootBuf, {
        id: `${childId}:0:subagent/end`,
        seq: rootBuf.nextSeq,
        sessionId: rootId,
        sourceSessionId: childId,
        type: 'subagent/end',
        at: Date.now(),
        agentId: childId,
        parentAgentId: (lineage?.parentId ?? parentId) === rootId ? 'main' : lineage?.parentId ?? parentId,
        role: lineage?.role,
        ok: stopReason === 'completed',
        stopReason,
        summary: typeof info?.output === 'string' ? info.output.slice(0, 140) : undefined,
      });
    } catch {
      // ignore
    }
  });

  listen('session/event', (session: any, rawEvent: any) => {
    try {
      const rawId = typeof session === 'string' ? session : session?.id;
      if (typeof rawId !== 'string' || !rawId) return;

      // Lazily learn child lineage from session.header if session/created was missed
      if (!childLineage.has(rawId) && session?.header?.origin === 'subagent' && typeof session.header.parentSession === 'string') {
        registerSession(session);
      }

      const lineage = childLineage.get(rawId);
      const rootBuf = ensureRootBuffer(lineage ? lineage.rootId : session);
      if (!rootBuf) return;

      if (!lineage && rawEvent?.type === 'session/title' && typeof rawEvent?.data?.title === 'string') {
        rootBuf.summary = { ...rootBuf.summary, title: rawEvent.data.title };
        broadcastSse('foundry', { type: 'session', summary: rootBuf.summary });
        return;
      }

      const overrides = lineage
        ? {
            agentId: rawId,
            parentAgentId: lineage.parentId === lineage.rootId ? 'main' : lineage.parentId,
            role: lineage.role,
            sourceSessionId: rawId,
          }
        : undefined;

      const normalized = normalizeRawSessionEvent(rootBuf.summary.id, rawEvent, rootBuf.nextSeq, overrides);
      if (!normalized) return;
      pushEventToBuffer(rootBuf, normalized);
    } catch {
      // Observation must never disturb the agent loop
    }
  });

  listen('agent/status', (payload: any) => {
    try {
      const rawId = payload?.agent?.id ?? payload?.agent?.session?.id;
      if (typeof rawId !== 'string') return;
      const lineage = childLineage.get(rawId);
      const buf = ensureRootBuffer(lineage ? lineage.rootId : payload.agent?.session ?? rawId);
      if (!buf) return;
      if (!lineage) {
        const nextStatus: SessionSummaryItem['status'] =
          payload.status === 'running'
            ? 'running'
            : buf.summary.status === 'awaiting_approval'
              ? 'awaiting_approval'
              : 'idle';
        buf.summary = { ...buf.summary, status: nextStatus, updatedAt: Date.now() };
        broadcastSse('foundry', { type: 'session', summary: buf.summary });
      }
    } catch {
      // ignore
    }
  });

  listen('agent/error', (payload: any) => {
    try {
      const rawId = payload?.agent?.id ?? payload?.agent?.session?.id;
      if (typeof rawId !== 'string') return;
      const lineage = childLineage.get(rawId);
      const buf = ensureRootBuffer(lineage ? lineage.rootId : payload.agent?.session ?? rawId);
      if (!buf) return;
      const message =
        payload?.error instanceof Error ? payload.error.message : String(payload?.error ?? '智能体运行异常');
      pushEventToBuffer(buf, {
        id: `${rawId}:0:agent/error`,
        seq: buf.nextSeq,
        sessionId: buf.summary.id,
        sourceSessionId: lineage ? rawId : undefined,
        type: 'agent/error',
        at: Date.now(),
        agentId: lineage ? rawId : 'main',
        parentAgentId: lineage ? (lineage.parentId === lineage.rootId ? 'main' : lineage.parentId) : undefined,
        ok: false,
        summary: message.slice(0, 180),
      });
    } catch {
      // ignore
    }
  });

  listen('agent/assistant-stream', (payload: any) => {
    try {
      const agent = payload?.agent;
      const frame = payload?.frame;
      const rawId = agent?.id ?? agent?.session?.id;
      if (typeof rawId !== 'string' || !frame) return;

      const lineage = childLineage.get(rawId);
      const rootSessionId = lineage ? lineage.rootId : rawId;
      const agentId = lineage ? rawId : 'main';

      let acc = pulseState.get(rawId);
      if (!acc) {
        acc = {
          lastSentAt: 0,
          chunkCountSinceSent: 0,
          latestSnippet: '',
          phase: 'thinking',
          rootSessionId,
          agentId,
        };
        pulseState.set(rawId, acc);
      }

      if (frame.type === 'start') {
        acc.phase = 'thinking';
        acc.chunkCountSinceSent = 1;
        acc.latestSnippet = '';
      } else if (frame.type === 'chunk') {
        acc.chunkCountSinceSent += 1;
        const extracted = extractStreamText(frame.chunk);
        if (extracted) {
          acc.phase = extracted.kind;
          acc.latestSnippet = (acc.latestSnippet + extracted.text).slice(-140);
        }
      } else if (frame.type === 'end') {
        acc.phase = 'idle';
        acc.chunkCountSinceSent = 0;
      }

      const emitNow = () => {
        if (!acc) return;
        acc.timer = undefined;
        const now = Date.now();
        const elapsed = Math.max(75, now - (acc.lastSentAt || now - config.streamPulseIntervalMs));
        const velocity =
          acc.phase === 'idle' ? 0 : Math.min(220, Math.round((acc.chunkCountSinceSent * 1000) / elapsed) * 3 + 24);
        acc.lastSentAt = now;
        acc.chunkCountSinceSent = 0;
        const pulse: LiveStreamPulse = {
          sessionId: acc.rootSessionId,
          agentId: acc.agentId,
          velocity,
          phase: acc.phase,
          snippet: acc.latestSnippet.trim(),
          at: now,
        };
        broadcastSse('foundry', { type: 'pulse', sessionId: acc.rootSessionId, pulse });
      };

      const now = Date.now();
      if (frame.type === 'end' || now - acc.lastSentAt >= config.streamPulseIntervalMs) {
        if (acc.timer) {
          clearTimeout(acc.timer);
          acc.timer = undefined;
        }
        emitNow();
      } else if (!acc.timer) {
        acc.timer = setTimeout(emitNow, config.streamPulseIntervalMs);
      }
    } catch {
      // ignore stream observation errors
    }
  });

  if (typeof ctx?.effect === 'function') {
    ctx.effect(
      () => () => {
        for (const u of unsubs) safeCall(u);
        for (const acc of pulseState.values()) {
          if (acc.timer) clearTimeout(acc.timer);
        }
        pulseState.clear();
      },
      'agent-foundry: live event listeners',
    );
  }

  // ---- Pure Live Host HTTP + SSE Routes ----
  if (!config.api) return;

  const listLiveSessions = (): SessionSummaryItem[] => {
    const rank = (s: SessionSummaryItem): number => {
      if (s.status === 'awaiting_approval') return 3;
      if (s.status === 'running') return 2;
      if (s.isLive) return 1;
      return 0;
    };
    return Array.from(buffers.values())
      .map((b) => b.summary)
      .sort((a, b) => rank(b) - rank(a) || b.updatedAt - a.updatedAt);
  };

  const mountRoutes = (hostCtx: any) => {
    const server = safeGet(hostCtx, 'webServer');
    if (!server || typeof server.register !== 'function') return;

    const unauthorized = (req: IncomingMessage, res: ServerResponse): boolean => {
      const connection = safeGet(hostCtx, 'connection');
      let status: number | undefined;
      try {
        status = typeof connection?.requestRejection === 'function' ? connection.requestRejection(req) : undefined;
      } catch {
        status = undefined;
      }
      if (status === undefined) return false;
      sendJson(res, status, { ok: false, error: 'unauthorized' });
      return true;
    };

    const disposers: Array<() => void> = [];
    const registerRoute = (route: {
      kind: 'exact' | 'prefix';
      path: string;
      handler: (req: IncomingMessage, res: ServerResponse) => Promise<void> | void;
    }) => {
      const d = server.register(route);
      if (typeof d === 'function') disposers.push(d);
    };

    registerRoute({
      kind: 'exact',
      path: '/agent-foundry/health',
      handler: (req, res) => {
        if (unauthorized(req, res)) return;
        if (req.method !== 'GET') return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
        sendJson(res, 200, {
          ok: true,
          plugin: 'dsh-plugin-agent-foundry',
          version: '2.0.0',
          mode: 'live-only',
          liveSessions: buffers.size,
          linkedSubagents: childLineage.size,
        });
      },
    });

    registerRoute({
      kind: 'exact',
      path: '/agent-foundry/sessions',
      handler: (req, res) => {
        if (unauthorized(req, res)) return;
        if (req.method !== 'GET') return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
        sendJson(res, 200, { ok: true, sessions: listLiveSessions() });
      },
    });

    registerRoute({
      kind: 'exact',
      path: '/agent-foundry/stream',
      handler: (req, res) => {
        if (unauthorized(req, res)) return;
        if (req.method !== 'GET') return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
        res.writeHead(200, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
          connection: 'keep-alive',
          'x-accel-buffering': 'no',
        });
        sseClients.add(res);

        const cleanup = () => {
          sseClients.delete(res);
        };
        req.on('close', cleanup);
        res.on('close', cleanup);
        res.on('error', cleanup);

        try {
          const sessions = listLiveSessions();
          const url = new URL(req.url || '/', 'http://127.0.0.1');
          const requestedId = url.searchParams.get('sessionId') || sessions[0]?.id;
          const activeBuf = requestedId ? buffers.get(requestedId) : undefined;
          const eventsBySession: Record<string, FoundryEvent[]> = {};
          for (const [sid, buf] of buffers.entries()) {
            eventsBySession[sid] = buf.events;
          }
          if (!res.writableEnded && !res.destroyed) {
            res.write(
              `event: foundry\ndata: ${JSON.stringify({
                type: 'init',
                sessions,
                sessionId: activeBuf?.summary.id ?? requestedId ?? '',
                events: activeBuf?.events ?? [],
                eventsBySession,
              })}\n\n`,
            );
          }
        } catch {
          // Best-effort initial live snapshot
        }
      },
    });

    const keepaliveTimer = setInterval(() => {
      for (const res of sseClients) {
        if (res.writableEnded || res.destroyed) {
          sseClients.delete(res);
          continue;
        }
        try {
          res.write(': keepalive\n\n');
        } catch {
          sseClients.delete(res);
        }
      }
    }, 15_000);
    keepaliveTimer.unref?.();

    if (typeof hostCtx?.effect === 'function') {
      hostCtx.effect(
        () => () => {
          clearInterval(keepaliveTimer);
          for (const d of disposers) safeCall(d);
          for (const res of sseClients) {
            try {
              res.end();
            } catch {
              // ignore
            }
          }
          sseClients.clear();
        },
        'agent-foundry: webServer routes',
      );
    }
  };

  if (typeof ctx?.inject === 'function') {
    ctx.inject(['webServer'], mountRoutes);
  } else {
    mountRoutes(ctx);
  }
}
