import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '@/components/ui';
import { RefreshCw, X } from 'lucide-react';

export function PwaUpdatePrompt() {
  const { needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW({ onRegisterError: (e) => console.warn('SW registration failed', e) });
  if (!needRefresh) return null;
  return (
    <div className="fixed inset-x-4 bottom-20 z-50 mx-auto flex max-w-sm items-center gap-3 rounded-2xl glass px-4 py-3 shadow-float lg:bottom-6" role="status">
      <RefreshCw className="h-5 w-5 text-emerald" />
      <p className="flex-1 text-sm">A new version of Wealth Compass is ready.</p>
      <Button size="sm" onClick={() => updateServiceWorker(true)}>Update</Button>
      <button aria-label="Dismiss" onClick={() => setNeedRefresh(false)} className="rounded-md p-1 text-fg-muted"><X className="h-4 w-4" /></button>
    </div>
  );
}
