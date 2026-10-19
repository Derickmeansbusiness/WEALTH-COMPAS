import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'gold' | 'link';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: ButtonVariant; size?: ButtonSize; loading?: boolean; }

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-emerald text-white hover:bg-emerald-600 active:bg-emerald-700 shadow-sm',
  secondary: 'bg-muted text-fg hover:bg-border-strong/40',
  outline: 'border border-border-strong bg-transparent text-fg hover:bg-muted',
  ghost: 'bg-transparent text-fg hover:bg-muted',
  danger: 'bg-rose text-white hover:opacity-90',
  gold: 'bg-gold text-navy hover:bg-gold-600',
  link: 'bg-transparent text-emerald underline-offset-4 hover:underline px-0 h-auto',
};
const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-sm gap-1.5',
  md: 'h-11 px-4 text-sm gap-2',
  lg: 'h-12 px-6 text-base gap-2',
  icon: 'h-11 w-11 p-0',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ className, variant = 'primary', size = 'md', loading, disabled, children, type = 'button', ...props }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn('inline-flex items-center justify-center rounded-xl font-medium transition-[transform,background-color,opacity] duration-150 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none select-none whitespace-nowrap', variants[variant], sizes[size], className)}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
});
