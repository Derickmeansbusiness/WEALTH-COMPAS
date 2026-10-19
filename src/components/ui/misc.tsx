import type { HTMLAttributes, ReactNode } from 'react';
import { motion, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { formatMoney, type Minor } from '@/lib/money';
import { useUI } from '@/store/ui';
import { Button } from './button';

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'gold' | 'info'; className?: string }) {
  const tones = {
    neutral: 'bg-muted text-fg-muted',
    success: 'bg-emerald-100 text-emerald-700 dark:bg-emerald/20 dark:text-emerald-100',
    warning: 'bg-amber-soft text-amber dark:bg-amber/20 dark:text-amber-soft',
    danger: 'bg-rose-soft text-rose dark:bg-rose/20 dark:text-rose-soft',
    gold: 'bg-gold-100 text-[#7a5f1d] dark:bg-gold/20 dark:text-gold',
    info: 'bg-sky/10 text-sky',
  };
  return <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide', tones[tone], className)}>{children}</span>;
}

export function ProgressBar({ value, tone = 'emerald', className, label }: { value: number; tone?: 'emerald' | 'gold' | 'rose' | 'amber' | 'navy'; className?: string; label?: string }) {
  const pct = Math.max(0, Math.min(100, value * 100));
  const colors = { emerald: 'bg-emerald', gold: 'bg-gold', rose: 'bg-rose', amber: 'bg-amber', navy: 'bg-navy dark:bg-slate' };
  const reduce = useReducedMotion();
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-muted', className)} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <motion.div className={cn('h-full rounded-full', colors[tone])} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: reduce ? 0 : 0.6, ease: [0.16, 1, 0.3, 1] }} />
    </div>
  );
}

export function ProgressRing({ value, size = 96, stroke = 9, tone = '#087f63', track, children, label }: { value: number; size?: number; stroke?: number; tone?: string; track?: string; children?: ReactNode; label?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value));
  const reduce = useReducedMotion();
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} role="progressbar" aria-valuenow={Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke={track ?? 'var(--bg-muted)'} strokeWidth={stroke} fill="none" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} stroke={tone} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - pct) }} transition={{ duration: reduce ? 0 : 0.9, ease: [0.16, 1, 0.3, 1] }} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('skeleton', className)} aria-hidden="true" {...props} />;
}

export function EmptyState({ icon, title, body, action, className }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong px-6 py-10 text-center', className)}>
      {icon && <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald dark:bg-emerald/15">{icon}</div>}
      <h3 className="font-display text-base font-semibold">{title}</h3>
      {body && <p className="mt-1 max-w-sm text-sm text-fg-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Animated integer display (spring-eased) that respects reduced motion. */
export function AnimatedNumber({ value, format, className }: { value: number; format: (v: number) => string; className?: string }) {
  const reduce = useReducedMotion();
  const spring = useSpring(reduce ? value : 0, { stiffness: 120, damping: 24, mass: 0.8 });
  const text = useTransform(spring, (v) => format(Math.round(v)));
  const [display, setDisplay] = useState(format(value));
  useEffect(() => { spring.set(value); }, [value, spring]);
  useEffect(() => text.on('change', (v) => setDisplay(v)), [text]);
  return <span className={cn('tnum', className)}>{reduce ? format(value) : display}</span>;
}

export function Money({ minor, currency, className, compact, showSign, animate, tone }: { minor: Minor; currency: string; className?: string; compact?: boolean; showSign?: boolean; animate?: boolean; tone?: 'auto' | 'none' }) {
  const { privacyMode, locale } = useUI();
  const fmt = (v: number) => formatMoney(v, currency, { locale, compact, showSign });
  const color = tone === 'auto' ? (minor > 0 ? 'text-emerald' : minor < 0 ? 'text-rose' : '') : '';
  if (privacyMode) return <span className={cn('tnum', className)} aria-label="hidden amount">{currency} ••••</span>;
  if (animate) return <AnimatedNumber value={minor} format={fmt} className={cn(color, className)} />;
  return <span className={cn('tnum', color, className)}>{fmt(minor)}</span>;
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-emerald">{eyebrow}</p>}
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-fg-muted sm:text-base">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function SegmentedControl<T extends string>({ value, onChange, options, className, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('inline-flex rounded-xl bg-muted p-1', className)}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={cn('relative rounded-lg px-3 py-1.5 text-sm font-medium transition-colors', value === o.value ? 'text-fg' : 'text-fg-muted hover:text-fg')}>
          {value === o.value && <motion.span layoutId={`seg-${label ?? 'x'}`} className="absolute inset-0 rounded-lg bg-elev shadow-sm" transition={{ duration: 0.2 }} />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, tabs, className }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: ReactNode; count?: number }[]; className?: string }) {
  return (
    <div role="tablist" className={cn('scrollbar-none -mx-1 flex gap-1 overflow-x-auto border-b border-border px-1', className)}>
      {tabs.map((t) => (
        <button key={t.value} role="tab" aria-selected={value === t.value} type="button" onClick={() => onChange(t.value)} className={cn('relative shrink-0 px-3 py-2.5 text-sm font-medium transition-colors', value === t.value ? 'text-fg' : 'text-fg-muted hover:text-fg')}>
          {t.label}{t.count != null && <span className="ml-1.5 rounded-full bg-muted px-1.5 text-xs">{t.count}</span>}
          {value === t.value && <motion.span layoutId="tab-underline" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-emerald" transition={{ duration: 0.2 }} />}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, sub, tone, className }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: 'up' | 'down' | 'neutral'; className?: string }) {
  return (
    <div className={cn('card p-4', className)}>
      <p className="text-xs font-medium uppercase tracking-wide text-fg-muted">{label}</p>
      <p className={cn('mt-1 font-display text-xl font-bold tracking-tight tnum sm:text-2xl', tone === 'up' && 'text-emerald', tone === 'down' && 'text-rose')}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-fg-muted">{sub}</p>}
    </div>
  );
}

export function InlineAlert({ tone = 'info', title, children, action }: { tone?: 'info' | 'warning' | 'danger' | 'success'; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  const tones = { info: 'border-sky/30 bg-sky/5 text-fg', warning: 'border-amber/40 bg-amber-soft/60 dark:bg-amber/10', danger: 'border-rose/40 bg-rose-soft/60 dark:bg-rose/10', success: 'border-emerald/40 bg-emerald-50 dark:bg-emerald/10' };
  return (
    <div className={cn('rounded-2xl border px-4 py-3 text-sm', tones[tone])} role={tone === 'danger' ? 'alert' : 'status'}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={cn('text-fg-muted', title && 'mt-0.5')}>{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Pill({ active, onClick, children }: { active?: boolean; onClick?: () => void; children: ReactNode }) {
  return (
    <Button type="button" variant={active ? 'primary' : 'outline'} size="sm" onClick={onClick} className={cn('rounded-full', !active && 'border-border')}>{children}</Button>
  );
}
