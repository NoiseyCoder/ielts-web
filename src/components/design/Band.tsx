import { cn } from '../../lib/cn';
import { formatBand } from '../../lib/format';

export function BandScale({
  current,
  target,
  min = 4,
  max = 9,
  className,
}: {
  current?: number | null;
  target?: number | null;
  min?: number;
  max?: number;
  className?: string;
}) {
  const clamp = (value: number) => Math.min(max, Math.max(min, value));
  const percent = (value: number) => ((clamp(value) - min) / (max - min)) * 100;
  const ticks = [4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];
  const labels = [5, 6, 7, 8, 9];
  return (
    <div className={cn('w-full', className)} role="img" aria-label={`Current band ${formatBand(current)}, target band ${formatBand(target)}`}>
      <div className="relative h-12">
        <div className="absolute inset-x-0 top-6 h-px bg-rule" />
        {ticks.map((tick) => (
          <span key={tick} className="absolute top-4 h-4 w-px bg-rule" style={{ left: `${percent(tick)}%` }} aria-hidden />
        ))}
        {labels.map((tick) => (
          <span
            key={tick}
            className="absolute top-8 -translate-x-1/2 text-[10px] font-semibold tabular text-muted"
            style={{ left: `${percent(tick)}%` }}
            aria-hidden
          >
            {tick}
          </span>
        ))}
        {current != null ? (
          <span className="absolute top-2.5 -translate-x-1/2" style={{ left: `${percent(current)}%` }} aria-hidden>
            <span className="block h-7 w-7 rounded-full border-[3px] border-paper bg-ink shadow-[0_1px_4px_rgba(28,27,24,0.25)]" />
          </span>
        ) : null}
        {target != null ? (
          <span className="absolute top-0 -translate-x-1/2" style={{ left: `${percent(target)}%` }} aria-hidden>
            <span className="block h-9 w-2 rounded-full bg-marigold" />
          </span>
        ) : null}
      </div>
      <div className="mt-1 flex items-center justify-between text-[11px] text-muted">
        <span>
          Current <strong className="tabular text-ink">{formatBand(current)}</strong>
        </span>
        <span>
          Target <strong className="tabular text-ink">{formatBand(target)}</strong>
        </span>
      </div>
    </div>
  );
}

export function ScoreStamp({ band, label = 'Overall band', className }: { band: number; label?: string; className?: string }) {
  return (
    <div
      className={cn('relative flex h-28 w-28 rotate-[-5deg] items-center justify-center rounded-full border-2 border-ink bg-paper', className)}
      role="img"
      aria-label={`${label}: ${formatBand(band)}`}
    >
      <span className="absolute inset-2 rounded-full border border-marigold" aria-hidden />
      <span className="absolute inset-3.5 rounded-full border border-ink/15" aria-hidden />
      <span className="relative text-center">
        <span className="block font-display text-[38px] leading-none tabular text-ink">{formatBand(band)}</span>
        <span className="mt-1 block text-[8px] font-bold uppercase tracking-[0.18em] text-muted">{label}</span>
      </span>
    </div>
  );
}

export function ProgressBar({
  value,
  max = 100,
  tone = 'indigo',
  label,
  className,
}: {
  value: number;
  max?: number;
  tone?: 'indigo' | 'marigold' | 'forest';
  label?: string;
  className?: string;
}) {
  const percent = Math.min(100, Math.max(0, (value / max) * 100));
  const tones = { indigo: 'bg-indigo', marigold: 'bg-marigold', forest: 'bg-forest' };
  return (
    <div className={cn('w-full', className)}>
      {label ? <p className="mb-1 text-[11px] font-semibold text-muted">{label}</p> : null}
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#e8dfcf]" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={max}>
        <div className={cn('h-full rounded-full transition-[width] duration-500', tones[tone])} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
