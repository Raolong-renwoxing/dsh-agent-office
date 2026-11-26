import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { FoundryClientStore } from '../client/store.ts';
import { FoundryView } from '../ui/FoundryView.tsx';

function FullscreenLiveGuild(): React.JSX.Element {
  const [store] = useState(() => new FoundryClientStore());
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    store.connectHostStream();
    return () => store.dispose();
  }, [store]);

  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);

  return (
    <div style={{ width: '100vw', height: '100vh', display: 'flex', overflow: 'hidden' }}>
      <FoundryView
        theme={theme}
        sessions={snap.sessions}
        activeSessionId={snap.activeSessionId}
        activeSessionTitle={snap.activeSessionTitle}
        events={snap.events}
        livePulse={snap.livePulse}
        onSelectSession={(id) => store.selectSession(id)}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />
    </div>
  );
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<FullscreenLiveGuild />);
}
