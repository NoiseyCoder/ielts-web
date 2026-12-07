import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { cn } from '../../lib/cn';

const DEFAULT_LENGTH = 6;

function toDigits(value: string, length: number) {
  return Array.from({ length }, (_, index) => value.replace(/\D/g, '')[index] ?? '');
}

export function OtpInput({
  value,
  onChange,
  disabled = false,
  invalid = false,
  length = DEFAULT_LENGTH,
  label = 'Verification code',
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  length?: number;
  label?: string;
}) {
  const [digits, setDigits] = useState<string[]>(() => toDigits(value, length));
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const compact = value.replace(/\D/g, '');

  useEffect(() => {
    if (digits.join('') !== compact) {
      setDigits(toDigits(value, length));
    }
    // The internal digit array intentionally keeps empty slots while the parent
    // only receives the compact code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, length]);

  function commit(next: string[]) {
    setDigits(next);
    onChange(next.join(''));
  }

  function focusAt(index: number) {
    const target = Math.max(0, Math.min(length - 1, index));
    refs.current[target]?.focus();
    refs.current[target]?.select();
  }

  function writeFrom(start: number, incoming: string) {
    if (!incoming) return;
    const next = [...digits];
    let cursor = start;
    for (const char of incoming.replace(/\D/g, '')) {
      if (cursor >= length) break;
      next[cursor] = char;
      cursor += 1;
    }
    commit(next);
    focusAt(cursor);
  }

  function handleChange(index: number, raw: string) {
    const incoming = raw.replace(/\D/g, '');
    if (!incoming) {
      const next = [...digits];
      next[index] = '';
      commit(next);
      return;
    }
    writeFrom(index, incoming);
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace') {
      event.preventDefault();
      const next = [...digits];
      if (next[index]) {
        next[index] = '';
        commit(next);
      } else if (index > 0) {
        next[index - 1] = '';
        commit(next);
        focusAt(index - 1);
      }
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focusAt(index - 1);
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      focusAt(index + 1);
    }
  }

  function handlePaste(index: number, event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;
    event.preventDefault();
    writeFrom(index, pasted.slice(0, length));
  }

  function handleFocus(index: number) {
    const firstEmpty = Math.min(compact.length, length - 1);
    if (index > firstEmpty) {
      refs.current[firstEmpty]?.focus();
    }
  }

  return (
    <div role="group" aria-label={label} className="flex items-center justify-between gap-1 sm:gap-2">
      {Array.from({ length }, (_, index) => (
        <input
          key={index}
          ref={(element) => {
            refs.current[index] = element;
          }}
          value={digits[index] ?? ''}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={(event) => handlePaste(index, event)}
          onFocus={() => handleFocus(index)}
          onPointerDown={(event) => event.currentTarget.select()}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={1}
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          disabled={disabled}
          aria-label={`${label}: digit ${index + 1} of ${length}`}
          aria-invalid={invalid || undefined}
          className={cn(
            'h-12 w-11 rounded-field border bg-paper text-center text-lg font-semibold tabular text-ink transition focus:border-indigo focus:outline-none focus:ring-2 focus:ring-indigo/15 disabled:opacity-60 sm:w-12',
            invalid ? 'border-danger' : 'border-rule',
          )}
        />
      ))}
    </div>
  );
}
