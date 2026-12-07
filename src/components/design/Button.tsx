import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
  full?: boolean;
  as?: 'button' | 'a';
  href?: string;
  target?: string;
  rel?: string;
  download?: string | boolean;
}

const variants: Record<Variant, string> = {
  primary: 'bg-indigo text-paper hover:bg-[#1a2435]',
  secondary: 'border border-rule bg-paper text-ink hover:bg-[#f4eee2]',
  ghost: 'bg-transparent text-indigo hover:bg-indigo-soft/60',
  danger: 'bg-danger text-white hover:bg-[#921d17]',
};

const sizes: Record<Size, string> = {
  sm: 'h-9 px-3 text-[13px]',
  md: 'h-11 px-4 text-sm',
  lg: 'h-13 px-5 text-[15px]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  leading,
  trailing,
  full,
  className,
  children,
  disabled,
  type = 'button',
  as = 'button',
  href,
  target,
  rel,
  download,
  ...props
}: ButtonProps) {
  const classes = cn(
    'inline-flex select-none items-center justify-center gap-2 rounded-field font-semibold tracking-[-0.01em] transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
    variants[variant],
    sizes[size],
    full && 'w-full',
    className,
  );

  if (as === 'a') {
    return (
      <a
        href={href}
        target={target}
        rel={rel}
        download={download}
        className={classes}
        aria-disabled={disabled || loading || undefined}
        {...(props as AnchorHTMLAttributes<HTMLAnchorElement>)}
      >
        {leading}
        {children}
        {trailing}
      </a>
    );
  }

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : leading}
      {children}
      {!loading && trailing}
    </button>
  );
}
