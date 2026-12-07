import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/cn';

export function Tabs({
  items,
  value,
  onChange,
  className,
}: {
  items: Array<{ value: string; label: string; count?: number }>;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={cn('no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1', className)} role="tablist">
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              'relative min-h-11 shrink-0 rounded-full px-3.5 py-2.5 text-[13px] font-semibold transition',
              active ? 'bg-indigo text-paper' : 'text-muted hover:bg-[#efe8da] hover:text-ink',
            )}
          >
            {item.label}
            {item.count != null ? <span className={cn('ml-1.5 text-[11px]', active ? 'text-paper/70' : 'text-muted')}>{item.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export function Segmented({
  items,
  value,
  onChange,
  className,
}: {
  items: Array<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={cn('flex rounded-full border border-rule bg-[#efe8da] p-1', className)} role="tablist">
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              'min-h-11 min-w-0 flex-1 rounded-full px-2.5 py-2.5 text-[12px] font-semibold transition',
              active ? 'bg-paper text-ink shadow-[0_1px_0_rgba(28,27,24,0.06)]' : 'text-muted hover:text-ink',
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

function pageWindow(page: number, totalPages: number) {
  const start = Math.max(1, Math.min(page - 1, totalPages - 2));
  return Array.from({ length: Math.min(3, totalPages) }, (_, index) => start + index);
}

export function Pagination({
  page,
  totalPages,
  onChange,
  className,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  className?: string;
}) {
  if (totalPages <= 1) return null;
  const pages = pageWindow(page, totalPages);
  return (
    <nav className={cn('flex items-center justify-between gap-3', className)} aria-label="Pagination">
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        className="inline-flex h-11 items-center gap-1 rounded-full border border-rule bg-paper px-3.5 text-[12px] font-semibold text-ink disabled:opacity-40"
      >
        <ChevronLeft className="h-4 w-4" /> Prev
      </button>
      <div className="flex items-center gap-1">
        {pages.map((number) => (
          <button
            key={number}
            type="button"
            aria-current={number === page ? 'page' : undefined}
            onClick={() => onChange(number)}
            className={cn(
              'h-11 min-w-11 rounded-full px-2.5 text-[12px] font-semibold transition',
              number === page ? 'bg-indigo text-paper' : 'text-muted hover:bg-[#efe8da] hover:text-ink',
            )}
          >
            {number}
          </button>
        ))}
        <span className="px-1 text-[12px] text-muted">of {totalPages}</span>
      </div>
      <button
        type="button"
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages}
        className="inline-flex h-11 items-center gap-1 rounded-full border border-rule bg-paper px-3.5 text-[12px] font-semibold text-ink disabled:opacity-40"
      >
        Next <ChevronRight className="h-4 w-4" />
      </button>
    </nav>
  );
}

export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-wrap items-center gap-2', className)}>{children}</div>;
}
