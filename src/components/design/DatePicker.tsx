import { useState } from 'react';
import { DayPicker } from 'react-day-picker';
import 'react-day-picker/style.css';
import { CalendarDays } from 'lucide-react';
import { cn } from '../../lib/cn';
import { formatDate } from '../../lib/format';

export function DatePicker({
  value,
  onChange,
  placeholder = 'Choose a date',
  disabledBefore,
  className,
  ariaLabel = 'Choose a date',
}: {
  value: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  disabledBefore?: Date;
  className?: string;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = value ? new Date(`${value}T12:00:00`) : undefined;
  return (
    <div className={cn('relative', className)}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex h-11 w-full items-center gap-2 rounded-field border border-rule bg-paper px-3.5 text-left text-sm text-ink transition hover:border-[#cdbfa9] focus:border-indigo focus:outline-none focus:ring-2 focus:ring-indigo/15"
      >
        <CalendarDays className="h-4 w-4 text-muted" />
        <span className={value ? 'text-ink' : 'text-muted/70'}>{value ? formatDate(value) : placeholder}</span>
      </button>
      {open ? (
        <>
          <button type="button" aria-label="Close calendar" className="fixed inset-0 z-20 cursor-default bg-transparent" onClick={() => setOpen(false)} />
          <div className="absolute left-0 z-30 mt-2 rounded-2xl border border-rule bg-paper p-3 shadow-sheet">
            <DayPicker
              mode="single"
              selected={selected}
              onSelect={(date) => {
                if (date) {
                  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
                  onChange(local.toISOString().slice(0, 10));
                  setOpen(false);
                }
              }}
              disabled={disabledBefore ? { before: disabledBefore } : undefined}
              showOutsideDays
            />
          </div>
        </>
      ) : null}
    </div>
  );
}
