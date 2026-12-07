import { useEffect, useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { api } from '../../lib/api';
import { Field, Input, Pill } from '../../components/design';

export const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,20}$/;

type AvailabilityState = 'idle' | 'checking' | 'available' | 'taken' | 'invalid' | 'error';

interface Availability {
  state: AvailabilityState;
  suggestions: string[];
}

interface AvailabilityResponse {
  available: boolean;
  reason?: string;
  suggestions?: string[];
}

export function UsernameField({
  value,
  onChange,
  disabled = false,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: string;
}) {
  const [availability, setAvailability] = useState<Availability>({ state: 'idle', suggestions: [] });

  useEffect(() => {
    const username = value.trim();
    if (!username) {
      setAvailability({ state: 'idle', suggestions: [] });
      return;
    }
    if (!USERNAME_PATTERN.test(username)) {
      setAvailability({ state: 'invalid', suggestions: [] });
      return;
    }

    setAvailability({ state: 'checking', suggestions: [] });
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const data = await api.get<AvailabilityResponse>(
          `/api/users/username-available?username=${encodeURIComponent(username)}`,
        );
        if (cancelled) return;
        setAvailability(
          data.available
            ? { state: 'available', suggestions: [] }
            : { state: 'taken', suggestions: data.suggestions ?? [] },
        );
      } catch {
        if (!cancelled) setAvailability({ state: 'error', suggestions: [] });
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [value]);

  const invalid = availability.state === 'taken' || availability.state === 'invalid' || Boolean(error);

  return (
    <Field
      label="Username"
      htmlFor="register-username"
      required
      error={error}
      hint="3–20 letters, numbers or underscores."
    >
      <Input
        id="register-username"
        name="username"
        value={value}
        onChange={(event) => onChange(event.target.value.toLowerCase())}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        disabled={disabled}
        invalid={invalid}
        placeholder="nadia_bd"
        aria-describedby="username-status"
      />
      <div id="username-status" aria-live="polite" className="min-h-5 text-[12px] leading-5">
        {availability.state === 'checking' ? (
          <span className="inline-flex items-center gap-1.5 text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            Checking availability…
          </span>
        ) : null}
        {availability.state === 'available' ? (
          <span className="inline-flex items-center gap-1.5 font-semibold text-forest">
            <Check className="h-3.5 w-3.5" aria-hidden />
            Available
          </span>
        ) : null}
        {availability.state === 'taken' ? (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-danger">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <X className="h-3.5 w-3.5" aria-hidden />
              Already taken.
            </span>
            {availability.suggestions.length ? (
              <>
                <span className="text-muted">Try</span>
                {availability.suggestions.map((suggestion) => (
                  <Pill
                    key={suggestion}
                    className="h-7"
                    onClick={() => onChange(suggestion)}
                    aria-label={`Use username ${suggestion}`}
                  >
                    {suggestion}
                  </Pill>
                ))}
              </>
            ) : null}
          </span>
        ) : null}
        {availability.state === 'invalid' ? (
          <span className="inline-flex items-center gap-1.5 text-danger">
            <X className="h-3.5 w-3.5" aria-hidden />
            Use 3–20 letters, numbers or underscores.
          </span>
        ) : null}
        {availability.state === 'error' ? (
          <span className="text-muted">Could not check availability. You can still try to create the account.</span>
        ) : null}
      </div>
    </Field>
  );
}
