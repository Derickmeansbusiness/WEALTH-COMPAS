import { useEffect, useState } from 'react';
import { AppRouter } from './app/router';
import { ErrorBoundary } from './app/ErrorBoundary';
import { Toaster } from '@/components/ui';
import { ensureSeeded } from '@/db/repo';
import { applyTheme, useUI } from '@/store/ui';
import { runRecurringRules } from '@/features/transactions/recurringRunner';
import { PwaUpdatePrompt } from './app/PwaUpdatePrompt';
import { LogoMark } from './app/layout/Logo';
import { SyncBoot } from '@/sync/SyncBoot';

export default function App() {
  const [ready, setReady] = useState(false);
  const theme = useUI((s) => s.theme);
  useEffect(() => { applyTheme(theme); }, [theme]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try { await ensureSeeded(); await runRecurringRules(); } catch (e) { console.error(e); }
      if (!cancelled) setReady(true);
    })();
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const h = () => { if (useUI.getState().theme === 'system') applyTheme('system'); };
    mq.addEventListener?.('change', h);
    return () => mq.removeEventListener?.('change', h);
  }, []);
  if (!ready) return <div className="flex min-h-dvh items-center justify-center bg-bg"><LogoMark size={56} className="animate-pulse" /></div>;
  return (
    <ErrorBoundary>
      <AppRouter />
      <Toaster />
      <PwaUpdatePrompt />
      <SyncBoot />
    </ErrorBoundary>
  );
}
