import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from './button';

export interface DialogProps { open: boolean; onClose: () => void; title?: ReactNode; description?: ReactNode; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl'; sheetOnMobile?: boolean; }

const sizes = { sm: 'sm:max-w-sm', md: 'sm:max-w-md', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' };

/** Accessible modal (role=dialog, focus trap via inert siblings, Escape to close). Renders as a bottom sheet on small screens. */
export function Dialog({ open, onClose, title, description, children, footer, size = 'md', sheetOnMobile = true }: DialogProps) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const root = document.getElementById('root');
    root?.setAttribute('inert', '');
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(() => { const first = ref.current?.querySelector<HTMLElement>('input,select,textarea,button:not([data-close])'); (first ?? ref.current)?.focus(); });
    return () => { document.removeEventListener('keydown', onKey); root?.removeAttribute('inert'); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          <div className="absolute inset-0 bg-navy-900/60 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === 'string' ? title : undefined}
            tabIndex={-1}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: sheetOnMobile ? 40 : 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: sheetOnMobile ? 40 : 12, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className={cn('relative z-10 flex max-h-[92dvh] w-full flex-col bg-elev shadow-float sm:rounded-3xl', sheetOnMobile ? 'rounded-t-3xl' : 'rounded-3xl m-4', sizes[size])}
          >
            <div className="flex items-start justify-between gap-4 px-5 pt-5 sm:px-6">
              <div className="min-w-0">
                {sheetOnMobile && <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-border-strong sm:hidden" />}
                {title && <h2 className="font-display text-lg font-semibold leading-tight">{title}</h2>}
                {description && <p className="mt-1 text-sm text-fg-muted">{description}</p>}
              </div>
              <Button data-close variant="ghost" size="icon" aria-label="Close" onClick={onClose} className="-mr-2 -mt-1 h-9 w-9 shrink-0"><X className="h-5 w-5" /></Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">{children}</div>
            {footer && <div className="flex flex-col-reverse gap-2 border-t border-border px-5 py-4 sm:flex-row sm:justify-end sm:px-6 safe-bottom">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, body, confirmLabel = 'Delete', danger = true }: { open: boolean; onClose: () => void; onConfirm: () => void | Promise<void>; title: string; body?: ReactNode; confirmLabel?: string; danger?: boolean }) {
  return (
    <Dialog open={open} onClose={onClose} title={title} size="sm" sheetOnMobile={false} footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} onClick={async () => { await onConfirm(); onClose(); }}>{confirmLabel}</Button></>}>
      <p className="text-sm text-fg-muted">{body ?? 'This action cannot be undone.'}</p>
    </Dialog>
  );
}
