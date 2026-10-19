import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, AlertCircle, Info, PartyPopper, X } from 'lucide-react';
import { useToast } from '@/store/toast';
import { cn } from '@/lib/cn';

const icons = { success: CheckCircle2, error: AlertCircle, info: Info, celebrate: PartyPopper };
export function Toaster() {
  const { toasts, dismiss } = useToast();
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-4 sm:top-auto sm:bottom-6 sm:items-end" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => {
          const I = icons[t.kind];
          return (
            <motion.div key={t.id} layout initial={{ opacity: 0, y: -12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.2 }} className={cn('pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl glass px-4 py-3 shadow-float', t.kind === 'error' && 'border-rose/40')}>
              <I className={cn('mt-0.5 h-5 w-5 shrink-0', t.kind === 'success' && 'text-emerald', t.kind === 'error' && 'text-rose', t.kind === 'info' && 'text-sky', t.kind === 'celebrate' && 'text-gold-600')} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{t.title}</p>
                {t.description && <p className="text-xs text-fg-muted">{t.description}</p>}
              </div>
              <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="rounded-md p-1 text-fg-muted hover:bg-muted"><X className="h-4 w-4" /></button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
