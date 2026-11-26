import React, { useEffect, useState, useSyncExternalStore } from 'react';
import type { PendingApprovalView } from '../ui/FoundryView.tsx';
import { FoundryView } from '../ui/FoundryView.tsx';
import { FoundryClientStore } from './store.ts';

export const inject = [
  'slots',
  'layout',
  'sessions',
  'uiSession',
  'uiWorkspace',
];

function readHostTheme(): 'dark' | 'light' {
  if (typeof document === 'undefined') return 'dark';
  const body = document.body;
  return body.hasAttribute('data-ds-dark-theme') &&
    body.getAttribute('data-ds-dark-theme') !== 'false'
    ? 'dark'
    : 'light';
}

function useHostTheme(): 'dark' | 'light' {
  const [theme, setTheme] = useState<'dark' | 'light'>(readHostTheme);
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const obs = new MutationObserver(() => setTheme(readHostTheme()));
    obs.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-ds-dark-theme', 'class'],
    });
    setTheme(readHostTheme());
    return () => obs.disconnect();
  }, []);
  return theme;
}

function PixelGuildGlyph({ size = 16 }: { size?: number }): React.JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      style={{ imageRendering: 'pixelated' }}
      aria-hidden="true"
    >
      <rect x="4" y="2" width="8" height="2" />
      <rect x="3" y="4" width="10" height="5" />
      <rect x="5" y="5" width="2" height="2" fill="#0d0a14" />
      <rect x="9" y="5" width="2" height="2" fill="#0d0a14" />
      <rect x="4" y="10" width="8" height="4" />
      <rect x="2" y="10" width="2" height="3" />
      <rect x="12" y="10" width="2" height="3" />
    </svg>
  );
}

export function apply(ctx: any): void {
  const store = new FoundryClientStore();
  store.connectHostStream();

  // Sync live DSH client session list & detect running sessions
  const syncSessions = () => {
    try {
      const snap = ctx.sessions?.list?.getSnapshot?.();
      const statusMap = ctx.uiSession?.sessionStatus?.getSnapshot?.();
      if (snap && Array.isArray(snap.ids) && snap.byId) {
        const items = snap.ids
          .map((id: string) => snap.byId[id])
          .filter(Boolean)
          .map((s: any) => ({
            id: s.id,
            title: s.title,
            cwd: s.cwd,
            running: Boolean(statusMap?.get?.(s.id)?.running),
          }));
        store.mergeClientSessions(items);
        const running = items.find((i: any) => i.running);
        if (running?.id) store.autoFollowRunningSession(running.id);
      }
    } catch {
      // ignore if sessions service is unavailable
    }
  };

  if (ctx.sessions?.list?.subscribe) {
    const unsub = ctx.sessions.list.subscribe(syncSessions);
    syncSessions();
    ctx.effect?.(() => unsub, 'agent-foundry: sessions sync');
  }

  if (ctx.uiSession?.sessionStatus?.subscribe) {
    const unsubStatus = ctx.uiSession.sessionStatus.subscribe(syncSessions);
    ctx.effect?.(() => unsubStatus, 'agent-foundry: status sync');
  }

  ctx.effect?.(() => () => store.dispose(), 'agent-foundry: store lifecycle');

  const resolvePendingApproval = (sessionId: string): PendingApprovalView | null => {
    if (!sessionId) return null;
    try {
      const statusMap = ctx.uiSession?.sessionStatus?.getSnapshot?.();
      const status = statusMap?.get?.(sessionId);
      const pending = status?.pendingInteraction;
      if (pending && pending.kind === 'approval') {
        const reasonText =
          typeof pending.displayReason?.zh === 'string'
            ? pending.displayReason.zh
            : typeof pending.displayReason?.en === 'string'
              ? pending.displayReason.en
              : pending.reason;
        return {
          toolName: pending.toolName || '高危操作',
          reason: reasonText,
          riskLevel: 'high',
        };
      }
    } catch {
      // ignore
    }
    return null;
  };

  const usePendingApproval = (sessionId: string): PendingApprovalView | null => {
    const [, setTick] = useState(0);
    useEffect(() => {
      const sub = ctx.uiSession?.sessionStatus?.subscribe;
      if (typeof sub !== 'function') return;
      return sub(() => setTick((t) => t + 1));
    }, []);
    return resolvePendingApproval(sessionId);
  };

  // 1. Conversation Header Quick-Open Button -> jumps straight into Fullscreen Live Pixel Guild
  const HeaderButton = ({ open }: { open: () => void }) => (
    <button
      type="button"
      onClick={open}
      title="打开全屏实时像素智体工坊"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        padding: '4px 10px',
        borderRadius: 999,
        border: '1px solid rgba(245,207,118,0.42)',
        background: 'transparent',
        color: 'inherit',
        fontSize: 12,
        fontWeight: 600,
        cursor: 'pointer',
      }}
    >
      <PixelGuildGlyph size={14} />
      <span>像素工坊</span>
    </button>
  );

  ctx.slots?.inject?.('conversation.session.header.actions', () =>
    ctx.slots.register(
      {
        name: 'conversation.session.header.actions',
        id: 'agent-foundry-open',
        inject: (sessionId: string) => ({
          open: () => {
            if (sessionId) store.focusSessionFromTab(sessionId);
            ctx.layout?.selectPanel?.('agent-foundry');
          },
        }),
      },
      HeaderButton,
    ),
  );

  // 2. Navigation Entry + Pure Fullscreen 2D Pixel Game (`main` slot)
  ctx.slots?.inject?.('sidebar.panellist', () =>
    ctx.slots.register(
      {
        name: 'sidebar.panellist',
        id: 'agent-foundry',
        order: 18,
        label: () => '像素智体工坊',
      },
      PixelGuildGlyph,
    ),
  );

  function FullscreenPixelGame(): React.JSX.Element {
    const hostTheme = useHostTheme();
    const [themeOverride, setThemeOverride] = useState<'dark' | 'light' | null>(null);
    const theme = themeOverride ?? hostTheme;

    const snap = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
    const pendingApproval = usePendingApproval(snap.activeSessionId);

    return (
      <FoundryView
        theme={theme}
        sessions={snap.sessions}
        activeSessionId={snap.activeSessionId}
        activeSessionTitle={snap.activeSessionTitle}
        events={snap.events}
        livePulse={snap.livePulse}
        pendingApproval={pendingApproval}
        onSelectSession={(id) => store.selectSession(id)}
        onBackToChat={() => {
          ctx.layout?.selectPanel?.(null);
          if (snap.activeSessionId) {
            try {
              ctx.uiWorkspace?.openSession?.(snap.activeSessionId);
            } catch {
              // ignore
            }
          }
        }}
        onToggleTheme={() => setThemeOverride((prev) => ((prev ?? hostTheme) === 'dark' ? 'light' : 'dark'))}
      />
    );
  }

  ctx.slots?.inject?.('main', () =>
    ctx.slots.register(
      {
        name: 'main',
        key: 'agent-foundry',
      },
      FullscreenPixelGame,
    ),
  );
}
