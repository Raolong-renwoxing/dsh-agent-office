import type {
  FoundryEvent,
  LiveStreamPulse,
  SessionSummaryItem,
} from '../shared/types.ts';

export interface FoundryStoreSnapshot {
  readonly sessions: readonly SessionSummaryItem[];
  readonly activeSessionId: string;
  readonly activeSessionTitle: string;
  readonly events: readonly FoundryEvent[];
  readonly livePulse: LiveStreamPulse | null;
}

const EMPTY_EVENTS: readonly FoundryEvent[] = [];

/**
 * Pure real-time client store for Agent Foundry (`dsh-plugin-agent-foundry`).
 * Zero replay history, zero mock scenarios — subscribes strictly to live Host SSE.
 */
export class FoundryClientStore {
  private sessions: SessionSummaryItem[] = [];
  private activeSessionId = '';
  private userPinnedSession = false;
  private readonly eventsBySession = new Map<string, FoundryEvent[]>();
  private livePulse: LiveStreamPulse | null = null;

  private eventSource: EventSource | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectDelayMs = 1000;
  private disposed = false;

  private readonly listeners = new Set<() => void>();
  private cachedSnapshot: FoundryStoreSnapshot | null = null;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(): void {
    this.cachedSnapshot = null;
    for (const fn of this.listeners) fn();
  }

  getSnapshot = (): FoundryStoreSnapshot => {
    if (this.cachedSnapshot) return this.cachedSnapshot;
    const sid = this.activeSessionId;
    const events = sid ? (this.eventsBySession.get(sid) ?? EMPTY_EVENTS) : EMPTY_EVENTS;
    const sess = this.sessions.find((s) => s.id === sid);
    const activeSessionTitle = sess?.title ?? (sid ? `实时会话 ${sid.slice(0, 6)}` : '智体工坊');

    this.cachedSnapshot = {
      sessions: this.sessions,
      activeSessionId: sid,
      activeSessionTitle,
      events,
      livePulse: this.livePulse && this.livePulse.sessionId === sid ? this.livePulse : null,
    };
    return this.cachedSnapshot;
  };

  connectHostStream(): void {
    if (this.disposed || typeof EventSource === 'undefined') return;
    this.closeStream();

    const url = this.activeSessionId
      ? `/agent-foundry/stream?sessionId=${encodeURIComponent(this.activeSessionId)}`
      : '/agent-foundry/stream';
    const es = new EventSource(url);
    this.eventSource = es;

    es.addEventListener('foundry', (rawMsg) => {
      this.reconnectDelayMs = 1000;
      try {
        const msg = JSON.parse((rawMsg as MessageEvent).data);
        this.handleHostMessage(msg);
      } catch {
        // Ignore malformed frame
      }
    });

    es.onerror = () => {
      this.closeStream();
      if (!this.disposed) {
        const delay = this.reconnectDelayMs;
        this.reconnectDelayMs = Math.min(8_000, Math.round(this.reconnectDelayMs * 1.5));
        this.reconnectTimer = setTimeout(() => this.connectHostStream(), delay);
      }
    };
  }

  private closeStream(): void {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private isSessionActive(sid: string): boolean {
    const s = this.sessions.find((item) => item.id === sid);
    return Boolean(s && (s.status === 'running' || s.status === 'awaiting_approval'));
  }

  private handleHostMessage(msg: any): void {
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'init') {
      if (Array.isArray(msg.sessions)) {
        this.sessions = msg.sessions;
      }
      if (msg.eventsBySession && typeof msg.eventsBySession === 'object') {
        for (const [sid, list] of Object.entries(msg.eventsBySession)) {
          if (Array.isArray(list)) {
            this.eventsBySession.set(sid, list as FoundryEvent[]);
          }
        }
      } else if (typeof msg.sessionId === 'string' && msg.sessionId && Array.isArray(msg.events)) {
        this.eventsBySession.set(msg.sessionId, msg.events);
      }

      if (!this.activeSessionId || !this.userPinnedSession) {
        const preferred =
          this.sessions.find((s) => s.status === 'awaiting_approval') ??
          this.sessions.find((s) => s.status === 'running') ??
          (typeof msg.sessionId === 'string' && msg.sessionId ? { id: msg.sessionId } : this.sessions[0]);
        if (preferred?.id) this.activeSessionId = preferred.id;
      }
      this.emit();
      return;
    }

    if (msg.type === 'session' && msg.summary) {
      this.upsertSessionSummary(msg.summary);
      if (
        !this.activeSessionId ||
        (!this.userPinnedSession &&
          !this.isSessionActive(this.activeSessionId) &&
          (msg.summary.status === 'running' || msg.summary.status === 'awaiting_approval'))
      ) {
        this.activeSessionId = msg.summary.id;
      }
      this.emit();
      return;
    }

    if (msg.type === 'event' && typeof msg.sessionId === 'string' && msg.event) {
      const list = this.eventsBySession.get(msg.sessionId) ?? [];
      if (!list.some((e) => e.id === msg.event.id)) {
        this.eventsBySession.set(msg.sessionId, [...list, msg.event]);
      }
      if (msg.summary) this.upsertSessionSummary(msg.summary);

      // Auto-follow whichever live session just started doing real work when current view is idle
      if (
        !this.activeSessionId ||
        (!this.userPinnedSession && !this.isSessionActive(this.activeSessionId))
      ) {
        this.activeSessionId = msg.sessionId;
      }
      this.emit();
      return;
    }

    if (msg.type === 'pulse' && msg.pulse) {
      this.livePulse = msg.pulse;
      if (!this.activeSessionId && typeof msg.pulse.sessionId === 'string') {
        this.activeSessionId = msg.pulse.sessionId;
      }
      this.emit();
    }
  }

  private upsertSessionSummary(summary: SessionSummaryItem): void {
    const idx = this.sessions.findIndex((s) => s.id === summary.id);
    const next = this.sessions.slice();
    if (idx >= 0) next[idx] = summary;
    else next.unshift(summary);
    next.sort((a, b) => {
      const rank = (s: SessionSummaryItem) =>
        s.status === 'awaiting_approval' ? 3 : s.status === 'running' ? 2 : s.isLive ? 1 : 0;
      return rank(b) - rank(a) || b.updatedAt - a.updatedAt;
    });
    this.sessions = next;
  }

  mergeClientSessions(
    list: readonly { id: string; title?: string; cwd?: string; running?: boolean }[],
  ): void {
    if (!Array.isArray(list)) return;
    let changed = false;
    const next = this.sessions.slice();
    for (const item of list) {
      if (!item?.id) continue;
      const idx = next.findIndex((s) => s.id === item.id);
      if (idx < 0) {
        next.push({
          id: item.id,
          title: item.title || `实时会话 ${item.id.slice(0, 6)}`,
          cwd: item.cwd,
          status: item.running ? 'running' : 'idle',
          activeBotCount: 1,
          activeToolCount: 0,
          eventCount: 0,
          updatedAt: Date.now(),
          isLive: true,
        });
        changed = true;
      } else if (item.title && next[idx].title.startsWith('实时会话 ')) {
        next[idx] = { ...next[idx], title: item.title };
        changed = true;
      }
    }
    if (changed) {
      this.sessions = next;
      if (!this.activeSessionId && next[0]) {
        this.activeSessionId = next[0].id;
      }
      this.emit();
    }
  }

  focusSessionFromTab(sessionId: string): void {
    if (!sessionId) return;
    this.activeSessionId = sessionId;
    this.userPinnedSession = true;
    this.emit();
  }

  selectSession(sessionId: string): void {
    if (!sessionId || sessionId === this.activeSessionId) return;
    this.activeSessionId = sessionId;
    this.userPinnedSession = true;
    this.emit();
  }

  autoFollowRunningSession(runningSessionId: string): void {
    if (!runningSessionId || this.userPinnedSession) return;
    if (!this.activeSessionId || !this.isSessionActive(this.activeSessionId)) {
      if (this.activeSessionId !== runningSessionId) {
        this.activeSessionId = runningSessionId;
        this.emit();
      }
    }
  }

  dispose(): void {
    this.disposed = true;
    this.closeStream();
    this.listeners.clear();
  }
}
