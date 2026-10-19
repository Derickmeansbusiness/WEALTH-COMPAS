import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import { ChevronDown } from 'lucide-react';

export function Label({ htmlFor, children, hint, className }: { htmlFor?: string; children: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <label htmlFor={htmlFor} className={cn('mb-1.5 flex items-baseline justify-between text-sm font-medium text-fg', className)}>
      <span>{children}</span>
      {hint && <span className="text-xs font-normal text-fg-muted">{hint}</span>}
    </label>
  );
}

export const inputClass = 'h-11 w-full rounded-xl border border-border-strong bg-elev px-3.5 text-[15px] text-fg placeholder:text-fg-subtle transition-colors focus:border-emerald focus:outline-none focus:ring-2 focus:ring-emerald/25 disabled:opacity-60';

export interface FieldProps { label?: ReactNode; hint?: ReactNode; error?: string; help?: ReactNode; className?: string; }

export const Input = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> & FieldProps & { prefix?: ReactNode; suffix?: ReactNode }>(function Input({ label, hint, error, help, className, id, prefix, suffix, ...props }, ref) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <div className={className}>
      {label && <Label htmlFor={inputId} hint={hint}>{label}</Label>}
      <div className="relative">
        {prefix && <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-fg-muted">{prefix}</span>}
        <input ref={ref} id={inputId} aria-invalid={!!error} aria-describedby={error ? `${inputId}-err` : help ? `${inputId}-help` : undefined} className={cn(inputClass, prefix && 'pl-14', suffix && 'pr-12', error && 'border-rose focus:border-rose focus:ring-rose/20')} {...props} />
        {suffix && <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm text-fg-muted">{suffix}</span>}
      </div>
      {error ? <p id={`${inputId}-err`} role="alert" className="mt-1 text-xs text-rose">{error}</p> : help ? <p id={`${inputId}-help`} className="mt-1 text-xs text-fg-muted">{help}</p> : null}
    </div>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps>(function Textarea({ label, hint, error, help, className, id, ...props }, ref) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <div className={className}>
      {label && <Label htmlFor={inputId} hint={hint}>{label}</Label>}
      <textarea ref={ref} id={inputId} aria-invalid={!!error} className={cn(inputClass, 'h-auto min-h-[88px] py-2.5', error && 'border-rose')} {...props} />
      {error ? <p role="alert" className="mt-1 text-xs text-rose">{error}</p> : help ? <p className="mt-1 text-xs text-fg-muted">{help}</p> : null}
    </div>
  );
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & FieldProps>(function Select({ label, hint, error, help, className, id, children, ...props }, ref) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <div className={className}>
      {label && <Label htmlFor={inputId} hint={hint}>{label}</Label>}
      <div className="relative">
        <select ref={ref} id={inputId} aria-invalid={!!error} className={cn(inputClass, 'appearance-none pr-10', error && 'border-rose')} {...props}>{children}</select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" aria-hidden="true" />
      </div>
      {error ? <p role="alert" className="mt-1 text-xs text-rose">{error}</p> : help ? <p className="mt-1 text-xs text-fg-muted">{help}</p> : null}
    </div>
  );
});

export function Switch({ checked, onChange, label, description, id, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: ReactNode; id?: string; disabled?: boolean }) {
  const auto = useId();
  const sid = id ?? auto;
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <label htmlFor={sid} className="min-w-0 cursor-pointer">
        <span className="block text-sm font-medium">{label}</span>
        {description && <span className="block text-xs text-fg-muted">{description}</span>}
      </label>
      <button id={sid} type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200', checked ? 'bg-emerald' : 'bg-border-strong', disabled && 'opacity-50')}>
        <span className={cn('absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform duration-200', checked && 'translate-x-5')} />
      </button>
    </div>
  );
}

export function Checkbox({ checked, onChange, label, id }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; id?: string }) {
  const auto = useId();
  const cid = id ?? auto;
  return (
    <label htmlFor={cid} className="flex cursor-pointer items-center gap-2.5 text-sm">
      <input id={cid} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4.5 w-4.5 rounded border-border-strong accent-emerald" />
      {label}
    </label>
  );
}

export function Slider({ label, value, min, max, step = 1, onChange, format, id }: { label: ReactNode; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string; id?: string }) {
  const auto = useId();
  const sid = id ?? auto;
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-sm">
        <label htmlFor={sid} className="font-medium">{label}</label>
        <span className="tnum text-fg-muted">{format ? format(value) : value}</span>
      </div>
      <input id={sid} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-2 w-full cursor-pointer appearance-none rounded-full accent-emerald" style={{ background: `linear-gradient(to right, var(--accent) ${pct}%, var(--bg-muted) ${pct}%)` }} />
    </div>
  );
}
