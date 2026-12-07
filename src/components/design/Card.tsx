import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { initials } from '../../lib/format';

export function Card({ children, className, interactive = false, ...props }: { children: ReactNode; className?: string; interactive?: boolean } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-card border border-rule bg-paper p-5',
        interactive && 'transition hover:border-[#cdbfa9] hover:shadow-[0_2px_0_rgba(28,27,24,0.03)]',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function Paper({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('reading-surface rounded-card border border-rule bg-paper px-5 py-6 text-ink sm:px-8 sm:py-8', className)}>
      {children}
    </div>
  );
}

type BadgeTone = 'neutral' | 'marigold' | 'forest' | 'danger' | 'info';

const badgeTones: Record<BadgeTone, string> = {
  neutral: 'bg-[#efe8da] text-ink',
  marigold: 'bg-marigold-soft text-ink',
  forest: 'bg-forest-soft text-forest',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
};

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: BadgeTone; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em]', badgeTones[tone], className)}>
      {children}
    </span>
  );
}

export function Pill({ children, active = false, className, ...props }: { children: ReactNode; active?: boolean; className?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-[12px] font-semibold transition',
        active ? 'border-indigo bg-indigo text-paper' : 'border-rule bg-paper text-muted hover:text-ink',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Avatar({ name, src, size = 'md', className }: { name: string; src?: string | null; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const sizes = { sm: 'h-8 w-8 text-[11px]', md: 'h-10 w-10 text-xs', lg: 'h-14 w-14 text-sm' };
  return (
    <span className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-rule bg-marigold-soft font-bold text-ink', sizes[size], className)}>
      {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : initials(name)}
    </span>
  );
}

export function Divider({ className }: { className?: string }) {
  return <hr className={cn('border-0 border-t border-rule', className)} />;
}

export function SectionHeader({ overline, title, action, className }: { overline?: string; title: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-3 flex items-end justify-between gap-4', className)}>
      <div>
        {overline ? <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">{overline}</p> : null}
        <h2 className="text-[22px] leading-tight text-ink">{title}</h2>
      </div>
      {action}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border border-rule bg-paper px-4 py-3">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular text-ink">{value}</p>
      {hint ? <p className="text-[11px] text-muted">{hint}</p> : null}
    </div>
  );
}
