import { Minus, Plus } from 'lucide-react';
import { formatBand } from '../../lib/format';

export function SkillStepper({
  label,
  hint,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  hint?: string;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  const decrease = Math.max(4, Math.round((value - 0.5) * 2) / 2);
  const increase = Math.min(9, Math.round((value + 0.5) * 2) / 2);

  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-rule bg-bone/60 px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink">{label}</p>
        {hint ? <p className="text-[11px] leading-4 text-muted">{hint}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          aria-label={`Decrease ${label} baseline`}
          onClick={() => onChange(decrease)}
          disabled={disabled || value <= 4}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-rule bg-paper text-ink transition hover:border-indigo hover:text-indigo disabled:opacity-40"
        >
          <Minus className="h-4 w-4" aria-hidden />
        </button>
        <span className="w-10 text-center text-lg font-semibold tabular text-ink" aria-live="polite">
          {formatBand(value)}
        </span>
        <button
          type="button"
          aria-label={`Increase ${label} baseline`}
          onClick={() => onChange(increase)}
          disabled={disabled || value >= 9}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-rule bg-paper text-ink transition hover:border-indigo hover:text-indigo disabled:opacity-40"
        >
          <Plus className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
