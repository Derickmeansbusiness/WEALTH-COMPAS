import { cn } from '@/lib/cn';
export function LogoMark({ className, size = 36 }: { className?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={cn('shrink-0', className)} aria-hidden="true">
      <defs><linearGradient id="wc-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#0b493c" /><stop offset="1" stopColor="#15a386" /></linearGradient></defs>
      <rect x="2" y="2" width="60" height="60" rx="18" fill="url(#wc-g)" />
      <circle cx="32" cy="32" r="19" fill="none" stroke="#f8f9f7" strokeOpacity="0.35" strokeWidth="2.5" />
      <path d="M32 13 L37.5 30 L32 51 L26.5 30 Z" fill="#d9bc76" />
      <path d="M13 32 L30 26.5 L51 32 L30 37.5 Z" fill="#f8f9f7" fillOpacity="0.9" />
      <circle cx="32" cy="32" r="3.2" fill="#101d30" />
    </svg>
  );
}
export function Wordmark({ className, light }: { className?: string; light?: boolean }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <LogoMark size={34} />
      <div className="leading-none">
        <p className={cn('font-display text-[15px] font-bold tracking-tight', light ? 'text-white' : 'text-fg')}>Wealth Compass</p>
        <p className={cn('mt-0.5 text-[10px] font-medium uppercase tracking-[0.14em]', light ? 'text-gold' : 'text-emerald')}>Track Today. Build Tomorrow.</p>
      </div>
    </div>
  );
}
