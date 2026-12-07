import type { ReactNode } from 'react';
import { AlertTriangle, Inbox, Loader2 } from 'lucide-react';
import { cn } from '../../lib/cn';

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-xl bg-[#e8dfcf]', className)} aria-hidden />;
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <div className="rounded-card border border-rule bg-paper p-5">
      <Skeleton className="mb-3 h-4 w-1/3" />
      <Skeleton className="mb-2 h-6 w-4/5" />
      {Array.from({ length: lines }).map((_, index) => (
        <Skeleton key={index} className={cn('mb-2 h-3', index === lines - 1 ? 'w-2/3' : 'w-full')} />
      ))}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('h-5 w-5 animate-spin text-indigo', className)} aria-label="Loading" />;
}

export function EmptyState({ title, description, action, icon, className }: { title: string; description: string; action?: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-card border border-dashed border-rule bg-paper/60 px-6 py-12 text-center', className)}>
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#efe8da] text-muted">
        {icon || <Inbox className="h-5 w-5" />}
      </div>
      <h3 className="text-lg text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-card border border-danger/30 bg-danger-soft/50 px-5 py-6">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 text-danger" />
        <div>
          <p className="font-semibold text-ink">That did not load.</p>
          <p className="mt-0.5 text-sm text-muted">{message}</p>
          {onRetry ? (
            <button type="button" onClick={onRetry} className="mt-3 text-sm font-semibold text-indigo underline underline-offset-4">
              Try again
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function InlineError({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-danger-soft px-3 py-2 text-[13px] text-danger" role="alert">{children}</p>;
}
