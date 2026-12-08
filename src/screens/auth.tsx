import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Eye,
  EyeOff,
  GraduationCap,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  DatePicker,
  Divider,
  Field,
  InlineError,
  Input,
  Select,
  Tabs,
} from '../components/design';
import { ApiError } from '../lib/api';
import { useSession } from '../lib/session';
import { formatBand, formatDate, maskDestination, plural, todayISO } from '../lib/format';
import { cn } from '../lib/cn';
import { useEnterAnimation } from '../lib/gsap';
import { OtpInput } from '../features/auth/OtpInput';
import { USERNAME_PATTERN, UsernameField } from '../features/auth/UsernameField';
import { SkillStepper } from '../features/auth/SkillStepper';

type AuthTab = 'login' | 'register';
type Channel = 'email' | 'phone';
type SkillKey = 'reading' | 'listening' | 'writing' | 'speaking';

interface SentCode {
  destination: string;
  expiresAt?: number;
  devCode?: string;
  previewUrl?: string;
  demo?: boolean;
}

const DEMO_ACCOUNTS = [
  { label: 'Demo student', email: 'demo@ielts.bd', password: 'demo1234' },
  { label: 'Nadia', email: 'nadia@ielts.bd', password: 'nadia1234' },
];

const CITIES = [
  'Dhaka',
  'Chattogram',
  'Sylhet',
  'Khulna',
  'Rajshahi',
  'Barishal',
  'Rangpur',
  'Mymensingh',
  'Cumilla',
  'Gazipur',
  'Narayanganj',
  "Cox's Bazar",
  'Other',
];

const BAND_OPTIONS = Array.from({ length: 11 }, (_, index) => 4 + index * 0.5);

const SKILLS: Array<{ key: SkillKey; label: string; hint: string }> = [
  { key: 'reading', label: 'Reading', hint: 'Passages, matching and true/false.' },
  { key: 'listening', label: 'Listening', hint: 'Sections, maps and note completion.' },
  { key: 'writing', label: 'Writing', hint: 'Task 1 reports and Task 2 essays.' },
  { key: 'speaking', label: 'Speaking', hint: 'Fluency, vocabulary and pronunciation.' },
];

const STEP_COPY = [
  {
    title: 'Tell us who you are',
    description: 'Your name and city keep your workbook and nearby test centers relevant.',
  },
  {
    title: 'Set your target',
    description: 'Pick the band you need and the date you sit the test.',
  },
  {
    title: 'Start from where you are',
    description: 'An honest baseline makes every later band comparison useful.',
  },
];

function describeError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 429) return `${error.message} Give it a moment, then try again.`;
    return error.message;
  }
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === 'string' && code.startsWith('auth/')) {
    if (code === 'auth/popup-closed-by-user') return 'Google sign-in was cancelled.';
    if (code === 'auth/popup-blocked' || code === 'auth/unauthorized-domain') {
      return 'Google sign-in needs a browser window. Open the app in Chrome and try again.';
    }
    return 'Google sign-in failed. Please try again.';
  }
  return 'Something went wrong. Check your connection and try again.';
}

function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 18 18" className="h-4 w-4">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.81.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H1.04v2.34A9 9 0 0 0 9 18Z" />
      <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V5.94H1.04a9 9 0 0 0 0 8.12l2.93-2.34Z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.47.89 11.43 0 9 0A9 9 0 0 0 1.04 5.94l2.93 2.34C4.68 5.16 6.66 3.58 9 3.58Z" />
    </svg>
  );
}

function Wordmark() {
  return (
    <Link to="/" aria-label="IELTS Prep BD home" className="inline-flex flex-col leading-none">
      <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-muted">IELTS</span>
      <span className="font-display text-[24px] leading-tight text-ink">Prep BD</span>
    </Link>
  );
}

function StepDots({ current, total = 3 }: { current: number; total?: number }) {
  return (
    <div className="flex items-center gap-2" role="group" aria-label={`Step ${current + 1} of ${total}`}>
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          aria-hidden
          className={cn(
            'h-2 rounded-full transition-all',
            index === current ? 'w-8 bg-marigold' : index < current ? 'w-2 bg-ink' : 'w-2 bg-rule',
          )}
        />
      ))}
      <span className="ml-1 text-[11px] font-semibold text-muted">
        Step {current + 1} of {total}
      </span>
    </div>
  );
}

function PasswordInput({
  id,
  value,
  onChange,
  visible,
  onToggle,
  autoComplete,
  placeholder,
  invalid,
  disabled,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  onToggle: () => void;
  autoComplete: string;
  placeholder?: string;
  invalid?: boolean;
  disabled?: boolean;
  describedBy?: string;
}) {
  return (
    <div className="relative">
      <Input
        id={id}
        name={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        invalid={invalid}
        disabled={disabled}
        className="pr-11"
        aria-describedby={describedBy}
      />
      <button
        type="button"
        onClick={onToggle}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-field text-muted transition hover:text-ink"
      >
        {visible ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
      </button>
    </div>
  );
}

export function AuthScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const requestedNext = searchParams.get('next');
  const nextPath = requestedNext && requestedNext.startsWith('/') && !requestedNext.startsWith('//') ? requestedNext : '/';
  const { login, register, googleSignIn } = useSession();

  const [tab, setTab] = useState<AuthTab>(() =>
    location.pathname.includes('/register') ? 'register' : 'login',
  );
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [form, setForm] = useState({ displayName: '', username: '', email: '', phone: '', password: '' });
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (location.pathname.includes('/register')) setTab('register');
    else if (location.pathname.includes('/login')) setTab('login');
  }, [location.pathname]);

  function switchTab(value: string) {
    setTab(value as AuthTab);
    setError(null);
    setFieldErrors({});
  }

  function updateField(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
    setError(null);
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (!identifier.trim() || !password) {
      setError('Enter your email or username and password.');
      return;
    }
    setBusy('login');
    try {
      await login(identifier.trim(), password);
      navigate(nextPath || '/', { replace: true });
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setBusy(null);
    }
  }

  async function signInDemo(account: (typeof DEMO_ACCOUNTS)[number]) {
    if (busy) return;
    setIdentifier(account.email);
    setPassword(account.password);
    setError(null);
    setBusy(`demo:${account.email}`);
    try {
      await login(account.email, account.password);
      navigate(nextPath || '/', { replace: true });
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setBusy(null);
    }
  }

  async function continueWithGoogle() {
    if (busy) return;
    setError(null);
    setBusy('google');
    try {
      await googleSignIn();
      navigate(nextPath || '/', { replace: true });
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setBusy(null);
    }
  }

  function validateRegister() {
    const next: Record<string, string> = {};
    if (form.displayName.trim().length < 2) next.displayName = 'Enter your name (at least 2 characters).';
    if (!USERNAME_PATTERN.test(form.username.trim())) next.username = 'Use 3–20 letters, numbers or underscores.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = 'Enter a valid email address.';
    if (form.phone.trim() && !/^\+?[0-9]{10,15}$/.test(form.phone.trim())) {
      next.phone = 'Use 10–15 digits, with an optional + country code.';
    }
    if (form.password.length < 8) next.password = 'Use at least 8 characters.';
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submitRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (!validateRegister()) return;
    setBusy('register');
    try {
      await register({
        displayName: form.displayName.trim(),
        username: form.username.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        password: form.password,
      });
      navigate('/auth/verify', { replace: true });
    } catch (caught) {
      if (caught instanceof ApiError) {
        if (caught.code === 'USERNAME_TAKEN') {
          setFieldErrors((current) => ({ ...current, username: caught.message }));
          setError(null);
          return;
        }
        if (caught.code === 'EMAIL_TAKEN') {
          setFieldErrors((current) => ({ ...current, email: caught.message }));
          setError(null);
          return;
        }
        if (caught.code === 'PHONE_TAKEN') {
          setFieldErrors((current) => ({ ...current, phone: caught.message }));
          setError(null);
          return;
        }
      }
      setError(describeError(caught));
    } finally {
      setBusy(null);
    }
  }

  const googleButton = (
    <Button
      type="button"
      variant="secondary"
      full
      size="lg"
      className="gap-2"
      loading={busy === 'google'}
      disabled={busy !== null}
      onClick={() => void continueWithGoogle()}
    >
      <GoogleMark />
      Continue with Google
    </Button>
  );

  const loginForm = (
    <form onSubmit={submitLogin} className="space-y-4" noValidate>
      {error ? <InlineError>{error}</InlineError> : null}
      <Field label="Email or username" htmlFor="login-identifier" required>
        <Input
          id="login-identifier"
          name="identifier"
          value={identifier}
          onChange={(event) => {
            setIdentifier(event.target.value);
            if (error) setError(null);
          }}
          autoComplete="username"
          autoCapitalize="none"
          placeholder="nadia@ielts.bd"
          disabled={busy !== null}
        />
      </Field>
      <Field label="Password" htmlFor="login-password" required>
        <PasswordInput
          id="login-password"
          value={password}
          onChange={(value) => {
            setPassword(value);
            if (error) setError(null);
          }}
          visible={showLoginPassword}
          onToggle={() => setShowLoginPassword((current) => !current)}
          autoComplete="current-password"
          placeholder="Your password"
          disabled={busy !== null}
        />
      </Field>
      <Button type="submit" full size="lg" loading={busy === 'login'} disabled={busy !== null}>
        Sign in
      </Button>
      {googleButton}
      <Divider />
      <div>
        <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">Demo access</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {DEMO_ACCOUNTS.map((account) => (
            <Button
              key={account.email}
              type="button"
              variant="secondary"
              full
              className="h-auto flex-col items-start gap-0.5 py-2.5 text-left"
              loading={busy === `demo:${account.email}`}
              disabled={busy !== null && busy !== `demo:${account.email}`}
              onClick={() => void signInDemo(account)}
            >
              <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                <UserRound className="h-3.5 w-3.5" aria-hidden />
                {account.label}
              </span>
              <span className="text-[11px] font-normal text-muted">
                {account.email} · {account.password}
              </span>
            </Button>
          ))}
        </div>
      </div>
      <p className="text-center text-[12px] text-muted">
        New here?{' '}
        <button
          type="button"
          onClick={() => switchTab('register')}
          className="font-semibold text-indigo underline underline-offset-4"
        >
          Create an account
        </button>
      </p>
    </form>
  );

  const registerForm = (
    <form onSubmit={submitRegister} className="space-y-4" noValidate>
      {error ? <InlineError>{error}</InlineError> : null}
      <Field label="Your name" htmlFor="register-name" required error={fieldErrors.displayName}>
        <Input
          id="register-name"
          name="name"
          value={form.displayName}
          onChange={(event) => updateField('displayName', event.target.value)}
          autoComplete="name"
          placeholder="Nadia Rahman"
          disabled={busy !== null}
          invalid={Boolean(fieldErrors.displayName)}
        />
      </Field>
      <UsernameField
        value={form.username}
        onChange={(value) => updateField('username', value)}
        disabled={busy !== null}
        error={fieldErrors.username}
      />
      <Field label="Email" htmlFor="register-email" required error={fieldErrors.email}>
        <Input
          id="register-email"
          name="email"
          type="email"
          value={form.email}
          onChange={(event) => updateField('email', event.target.value)}
          autoComplete="email"
          autoCapitalize="none"
          placeholder="you@example.com"
          disabled={busy !== null}
          invalid={Boolean(fieldErrors.email)}
        />
      </Field>
      <Field
        label="Phone (optional)"
        htmlFor="register-phone"
        error={fieldErrors.phone}
        hint="Add a number to verify by SMS later."
      >
        <Input
          id="register-phone"
          name="phone"
          type="tel"
          value={form.phone}
          onChange={(event) => updateField('phone', event.target.value)}
          autoComplete="tel"
          placeholder="+8801700000000"
          disabled={busy !== null}
          invalid={Boolean(fieldErrors.phone)}
        />
      </Field>
      <Field
        label="Password"
        htmlFor="register-password"
        required
        error={fieldErrors.password}
        hint="At least 8 characters."
      >
        <PasswordInput
          id="register-password"
          value={form.password}
          onChange={(value) => updateField('password', value)}
          visible={showRegisterPassword}
          onToggle={() => setShowRegisterPassword((current) => !current)}
          autoComplete="new-password"
          placeholder="Create a password"
          invalid={Boolean(fieldErrors.password)}
          disabled={busy !== null}
        />
      </Field>
      <Button type="submit" full size="lg" loading={busy === 'register'} disabled={busy !== null}>
        Create account
      </Button>
      {googleButton}
      <div className="flex items-start gap-2 rounded-2xl bg-indigo-soft/60 px-3 py-2.5 text-[12px] leading-5 text-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo" aria-hidden />
        <span>Next: verify your email and phone with a 6-digit code. It takes under a minute.</span>
      </div>
      <p className="text-center text-[12px] text-muted">
        Already registered?{' '}
        <button
          type="button"
          onClick={() => switchTab('login')}
          className="font-semibold text-indigo underline underline-offset-4"
        >
          Sign in
        </button>
      </p>
    </form>
  );

  return (
    <div className="min-h-screen bg-bone">
      <div className="mx-auto grid min-h-screen w-full max-w-[1240px] lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
        <aside className="hidden flex-col justify-between border-r border-rule px-10 py-12 lg:flex xl:px-14">
          <div>
            <Wordmark />
            <div className="mt-16 max-w-md">
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-muted">Ink &amp; Marigold</p>
              <h2 className="mt-3 font-display text-[46px] leading-[1.02] tracking-[-0.02em] text-ink">
                A calmer route to a higher band.
              </h2>
              <p className="mt-5 max-w-sm text-sm leading-6 text-muted">
                Band-scored practice, a verified account and one clear next action. No noise between you and the
                test.
              </p>
              <ul className="mt-8 space-y-3 text-sm text-ink">
                {[
                  'Band-first feedback on every attempt.',
                  'Email and phone verification you can inspect.',
                  'Centers, coach and progress in one workbook.',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-marigold" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="rounded-card border border-rule bg-paper p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">Seeded demo accounts</p>
            <dl className="mt-2 space-y-1.5 text-[13px]">
              {DEMO_ACCOUNTS.map((account) => (
                <div key={account.email} className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted">{account.label}</dt>
                  <dd className="font-semibold text-ink">{account.email}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-[11px] text-muted">
              Passwords: {DEMO_ACCOUNTS[0].password} and {DEMO_ACCOUNTS[1].password}
            </p>
          </div>
        </aside>

        <main className="flex flex-col px-5 py-8 sm:px-8 lg:justify-center lg:px-12 lg:py-12">
          <div className="mb-8 lg:hidden">
            <Wordmark />
          </div>
          <div className="w-full max-w-[480px] lg:mx-auto">
            <div className="mb-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Welcome</p>
              <h1 className="mt-2 text-[32px] leading-tight text-ink sm:text-[38px]">
                {tab === 'login' ? 'Sign in' : 'Create account'}
              </h1>
              <p className="mt-2 text-sm leading-6 text-muted">
                {tab === 'login'
                  ? 'Pick up your workbook where you left it.'
                  : 'Claim your username, then verify email and phone.'}
              </p>
            </div>

            <Tabs
              items={[
                { value: 'login', label: 'Sign in' },
                { value: 'register', label: 'Create account' },
              ]}
              value={tab}
              onChange={switchTab}
            />

            <Card className="mt-3 p-5 sm:p-6">
              <div role="tabpanel" aria-label={`${tab === 'login' ? 'Sign in' : 'Create account'} form`}>
                {tab === 'login' ? loginForm : registerForm}
              </div>
            </Card>

            <div className="mt-5 space-y-2 text-center text-[12px] text-muted">
              <p>Verification and onboarding open after you sign in.</p>
              <p>Demo accounts run on this device only.</p>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

function ChannelCard({
  title,
  destination,
  verified,
  active,
  sending,
  disabled,
  cooldown,
  sent,
  icon,
  onSelect,
  onSend,
}: {
  title: string;
  destination?: string;
  verified: boolean;
  active: boolean;
  sending: boolean;
  disabled: boolean;
  cooldown: number;
  sent: boolean;
  icon: React.ReactNode;
  onSelect: () => void;
  onSend: () => void;
}) {
  return (
    <Card className={cn('flex flex-col gap-3 p-4 transition', active ? 'border-indigo ring-1 ring-indigo/15' : '')}>
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={active}
        className="flex w-full items-start gap-3 text-left"
      >
        <span
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
            verified ? 'bg-forest-soft text-forest' : active ? 'bg-indigo-soft text-indigo' : 'bg-bone text-muted',
          )}
          aria-hidden
        >
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-ink">{title}</span>
            <Badge tone={verified ? 'forest' : 'neutral'}>
              {verified ? <Check className="h-3 w-3" aria-hidden /> : <Clock className="h-3 w-3" aria-hidden />}
              {verified ? 'Verified' : 'Not verified'}
            </Badge>
          </span>
          <span className="mt-0.5 block truncate text-[12px] text-muted">
            {destination ? maskDestination(destination) : 'No destination on file'}
          </span>
        </span>
      </button>
      {!destination ? (
        <p className="text-[11px] leading-4 text-muted">
          Add {title === 'Email' ? 'an email address' : 'a phone number'} from Profile first.
        </p>
      ) : null}
      <Button
        type="button"
        variant={active ? 'primary' : 'secondary'}
        size="sm"
        full
        loading={sending}
        disabled={disabled || !destination}
        onClick={onSend}
      >
        {sending ? 'Sending code' : cooldown > 0 ? `Resend in ${cooldown}s` : sent ? 'Resend code' : 'Send code'}
      </Button>
    </Card>
  );
}

export function VerifyScreen() {
  const navigate = useNavigate();
  const { user, requestVerification, confirmVerification } = useSession();

  const [channel, setChannel] = useState<Channel>(() => {
    if (user?.email && !user.emailVerified) return 'email';
    if (user?.phone && !user.phoneVerified) return 'phone';
    return 'email';
  });
  const [sent, setSent] = useState<Record<Channel, SentCode | null>>({ email: null, phone: null });
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [codeInvalid, setCodeInvalid] = useState(false);
  const [sending, setSending] = useState<Channel | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [justVerified, setJustVerified] = useState<Channel | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [resendUntil, setResendUntil] = useState<Record<Channel, number>>({ email: 0, phone: 0 });
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const latest = Math.max(resendUntil.email, resendUntil.phone);
    if (latest <= Date.now()) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= latest) window.clearInterval(timer);
    }, 500);
    return () => window.clearInterval(timer);
  }, [resendUntil.email, resendUntil.phone]);

  function cooldownFor(target: Channel) {
    return Math.max(0, Math.ceil((resendUntil[target] - now) / 1000));
  }

  if (!user) return <Navigate to="/auth" replace />;

  const destinations: Record<Channel, string | undefined> = {
    email: user.email || undefined,
    phone: user.phone || undefined,
  };
  const sentForChannel = sent[channel];
  const secondsLeft = cooldownFor(channel);
  const allVerified = Boolean(user.emailVerified && user.phoneVerified);
  const showSuccess = allVerified || justVerified !== null;
  const attemptsLeft = Math.max(0, 5 - attempts);

  function selectChannel(next: Channel) {
    if (next === channel) return;
    setChannel(next);
    setCode('');
    setError(null);
    setCodeInvalid(false);
    setAttempts(0);
  }

  async function sendCode(target: Channel) {
    if (sending) return;
    const destination = destinations[target];
    if (!destination) {
      setError(target === 'email' ? 'Add an email address first.' : 'Add a phone number first.');
      return;
    }
    setChannel(target);
    setCode('');
    setAttempts(0);
    setError(null);
    setCodeInvalid(false);
    setSending(target);
    try {
      const result = await requestVerification(target);
      setSent((current) => ({
        ...current,
        [target]: {
          destination: result.destination,
          expiresAt: result.expiresAt,
          devCode: result.devCode,
          previewUrl: result.previewUrl,
          demo: result.demo,
        },
      }));
      setResendUntil((current) => ({ ...current, [target]: Date.now() + 30_000 }));
      setNow(Date.now());
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 429) {
        setResendUntil((current) => ({ ...current, [target]: Date.now() + 30_000 }));
        setNow(Date.now());
      }
      setError(describeError(caught));
    } finally {
      setSending(null);
    }
  }

  async function submitCode() {
    if (code.length !== 6 || confirming) return;
    setError(null);
    setCodeInvalid(false);
    setConfirming(true);
    try {
      await confirmVerification(channel, code);
      setJustVerified(channel);
      setCode('');
      setAttempts(0);
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'INVALID_CODE') {
        setAttempts((current) => Math.min(5, current + 1));
      }
      setCodeInvalid(true);
      setError(describeError(caught));
    } finally {
      setConfirming(false);
    }
  }

  return (
    <div className="min-h-screen bg-bone">
      <header className="sticky top-0 z-30 border-b border-rule bg-bone/95 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-[1120px] items-center justify-between px-5">
          <Wordmark />
          <Link to="/" className="text-[12px] font-semibold text-muted transition hover:text-ink">
            Skip for now
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[720px] px-5 py-8 sm:px-6">
        <div className="mb-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Step 2 of 3</p>
          <h1 className="mt-2 text-[30px] leading-tight text-ink sm:text-[36px]">Verify your account</h1>
          <p className="mt-2 max-w-lg text-sm leading-6 text-muted">
            Signed in as <span className="font-semibold text-ink">{user.displayName}</span>. Confirm your email and
            phone so password resets and session checks have a real destination.
          </p>
          <div className="mt-4">
            <StepDots current={1} />
          </div>
        </div>

        {showSuccess ? (
          <div role="status" className="mb-4 rounded-card border border-forest/30 bg-forest-soft/50 p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-forest text-paper">
                <Check className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <h2 className="text-xl text-ink">{allVerified ? 'Both channels verified' : `${justVerified === 'email' ? 'Email' : 'Phone'} verified`}</h2>
                <p className="mt-1 text-sm leading-6 text-muted">
                  {allVerified
                    ? 'Your account is ready. Set a target band and exam date to finish setup.'
                    : `Verify your ${justVerified === 'email' ? 'phone' : 'email'} too, or move on to your target.`}
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" onClick={() => navigate('/onboarding')} trailing={<ArrowRight className="h-4 w-4" aria-hidden />}>
                Set your target
              </Button>
              <Button type="button" variant="secondary" onClick={() => navigate('/')}>
                Go to Home
              </Button>
            </div>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <ChannelCard
            title="Email"
            destination={destinations.email}
            verified={user.emailVerified}
            active={channel === 'email'}
            sending={sending === 'email'}
            disabled={sending !== null || confirming || cooldownFor('email') > 0}
            cooldown={cooldownFor('email')}
            sent={Boolean(sent.email)}
            icon={<Mail className="h-5 w-5" aria-hidden />}
            onSelect={() => selectChannel('email')}
            onSend={() => void sendCode('email')}
          />
          <ChannelCard
            title="Phone"
            destination={destinations.phone}
            verified={user.phoneVerified}
            active={channel === 'phone'}
            sending={sending === 'phone'}
            disabled={sending !== null || confirming || cooldownFor('phone') > 0}
            cooldown={cooldownFor('phone')}
            sent={Boolean(sent.phone)}
            icon={<Phone className="h-5 w-5" aria-hidden />}
            onSelect={() => selectChannel('phone')}
            onSend={() => void sendCode('phone')}
          />
        </div>

        <div id="verify-code-panel" className="mt-4">
          <Card className="p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">6-digit code</p>
                <h2 className="mt-1 text-xl text-ink">
                  Enter your {channel === 'email' ? 'email' : 'phone'} code
                </h2>
                <p className="mt-1 text-sm text-muted">
                  {sentForChannel
                    ? `Sent to ${maskDestination(sentForChannel.destination)}.`
                    : destinations[channel]
                      ? `Send a code to ${maskDestination(destinations[channel] as string)}.`
                      : 'Add a destination before sending a code.'}
                </p>
              </div>
              <Badge tone="marigold">
                <ShieldCheck className="h-3 w-3" aria-hidden />
                Step 2
              </Badge>
            </div>

            <div className="mt-5">
              <OtpInput
                value={code}
                onChange={(next) => {
                  setCode(next);
                  if (error) {
                    setError(null);
                    setCodeInvalid(false);
                  }
                }}
                invalid={codeInvalid}
                disabled={confirming || sending !== null}
              />
            </div>

            {attemptsLeft < 5 ? (
              <p className={cn('mt-2 text-[12px]', attemptsLeft > 0 ? 'text-danger' : 'text-muted')} aria-live="polite">
                {attemptsLeft > 0 ? `${plural(attemptsLeft, 'attempt')} left on this code.` : 'Code used up. Request a new one.'}
              </p>
            ) : null}

            {error ? (
              <div className="mt-3">
                <InlineError>{error}</InlineError>
              </div>
            ) : null}

            <Button
              type="button"
              full
              className="mt-4"
              loading={confirming}
              disabled={code.length !== 6 || confirming || sending !== null}
              onClick={() => void submitCode()}
            >
              Confirm code
            </Button>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-muted">Codes expire in 10 minutes. Demo codes appear below.</p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={secondsLeft > 0 || sending !== null || !destinations[channel]}
                onClick={() => void sendCode(channel)}
              >
                {secondsLeft > 0
                  ? `Resend in ${secondsLeft}s`
                  : sentForChannel
                    ? 'Resend code'
                    : 'Send code'}
              </Button>
            </div>
          </Card>
        </div>

        {sentForChannel && (sentForChannel.devCode || sentForChannel.previewUrl) ? (
          <div className="mt-3 rounded-card border border-info/25 bg-info-soft/50 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-info">Development delivery</p>
            {sentForChannel.devCode ? (
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-[11px] text-muted">Code</span>
                <span className="text-2xl font-semibold tracking-[0.22em] tabular text-ink">{sentForChannel.devCode}</span>
              </div>
            ) : null}
            {sentForChannel.previewUrl ? (
              <a
                href={sentForChannel.previewUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-indigo underline underline-offset-4"
              >
                Open the Ethereal inbox
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </a>
            ) : null}
            <p className="mt-1 text-[11px] leading-4 text-muted">
              Only shown outside production. Use the code here if the inbox is slow.
            </p>
          </div>
        ) : null}

        <div className="mt-5 flex items-start gap-2 rounded-2xl border border-rule bg-paper/60 px-3 py-2.5 text-[12px] leading-5 text-muted">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo" aria-hidden />
          <span>Verification is tied to your session. Refreshing keeps you signed in; logging out clears the cookie.</span>
        </div>
      </main>
    </div>
  );
}

function clampBand(value: unknown, fallback: number) {
  const numeric = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(9, Math.max(4, Math.round(numeric * 2) / 2));
}

function readBaselines(userId: string | undefined): Record<SkillKey, number> {
  const fallback: Record<SkillKey, number> = { reading: 5.5, listening: 5.5, writing: 5.5, speaking: 5.5 };
  if (!userId || typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(`ielts.baselines:${userId}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Record<SkillKey, number>>;
    return {
      reading: clampBand(parsed.reading, fallback.reading),
      listening: clampBand(parsed.listening, fallback.listening),
      writing: clampBand(parsed.writing, fallback.writing),
      speaking: clampBand(parsed.speaking, fallback.speaking),
    };
  } catch {
    return fallback;
  }
}

export function OnboardingScreen() {
  const navigate = useNavigate();
  const { user, patchUser } = useSession();

  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [city, setCity] = useState(user?.city ?? '');
  const [targetBand, setTargetBand] = useState(() => {
    const band = user?.targetBand;
    return band != null && band >= 4 && band <= 9 ? String(band) : '7';
  });
  const [examDate, setExamDate] = useState<string | null>(user?.examDate ?? null);
  const [baselines, setBaselines] = useState<Record<SkillKey, number>>(() => readBaselines(user?.id));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const stepRef = useEnterAnimation<HTMLDivElement>([step]);

  if (!user) return <Navigate to="/auth" replace />;

  const userId = user.id;
  const stepCopy = STEP_COPY[step];
  const cityOptions = city && !CITIES.includes(city) ? [city, ...CITIES] : CITIES;
  const minimumDate = todayISO();

  function updateDisplayName(value: string) {
    setDisplayName(value);
    setFieldErrors((current) => {
      if (!current.displayName) return current;
      const next = { ...current };
      delete next.displayName;
      return next;
    });
  }

  function updateCity(value: string) {
    setCity(value);
    setFieldErrors((current) => {
      if (!current.city) return current;
      const next = { ...current };
      delete next.city;
      return next;
    });
  }

  function validateStep(current: number) {
    const next: Record<string, string> = {};
    if (current === 0) {
      if (displayName.trim().length < 2) next.displayName = 'Enter your name (at least 2 characters).';
      if (!city.trim()) next.city = 'Choose your city.';
    }
    if (current === 1) {
      const band = Number(targetBand);
      if (!Number.isFinite(band) || band < 4 || band > 9) next.targetBand = 'Choose a target band between 4.0 and 9.0.';
      if (!examDate) next.examDate = 'Pick your exam date.';
      else if (examDate < minimumDate) next.examDate = 'Pick a date in the future.';
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  }

  function goNext() {
    setError(null);
    if (!validateStep(step)) return;
    setStep((current) => Math.min(2, current + 1));
  }

  function goBack() {
    setError(null);
    setFieldErrors({});
    setStep((current) => Math.max(0, current - 1));
  }

  async function finish() {
    setError(null);
    if (!validateStep(2)) return;
    if (displayName.trim().length < 2 || !city.trim() || !examDate) {
      setError('Some details are missing. Go back and complete the earlier steps.');
      return;
    }
    const band = Number(targetBand);
    if (!Number.isFinite(band) || band < 4 || band > 9) {
      setError('Choose a target band between 4.0 and 9.0.');
      return;
    }
    setSaving(true);
    try {
      await patchUser({
        displayName: displayName.trim(),
        city: city.trim(),
        targetBand: Number(targetBand),
        examDate,
      });
      try {
        window.localStorage.setItem(`ielts.baselines:${userId}`, JSON.stringify(baselines));
      } catch {
        /* Baselines are a local convenience; the profile still saves. */
      }
      navigate('/', { replace: true });
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-bone">
      <header className="sticky top-0 z-30 border-b border-rule bg-bone/95 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-[1120px] items-center justify-between px-5">
          <Wordmark />
          <Link to="/" className="text-[12px] font-semibold text-muted transition hover:text-ink">
            Skip for now
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[640px] px-5 py-8 sm:px-6">
        <div className="mb-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Onboarding</p>
          <h1 className="mt-2 text-[30px] leading-tight text-ink sm:text-[36px]">{stepCopy.title}</h1>
          <p className="mt-2 max-w-lg text-sm leading-6 text-muted">{stepCopy.description}</p>
          <div className="mt-4">
            <StepDots current={step} />
          </div>
        </div>

        <Card className="p-5 sm:p-7">
          <div ref={stepRef}>
            {step === 0 ? (
              <div className="space-y-4">
                <Field label="Full name" htmlFor="onboarding-name" required error={fieldErrors.displayName}>
                  <Input
                    id="onboarding-name"
                    name="name"
                    value={displayName}
                    onChange={(event) => updateDisplayName(event.target.value)}
                    autoComplete="name"
                    placeholder="Nadia Rahman"
                    disabled={saving}
                    invalid={Boolean(fieldErrors.displayName)}
                  />
                </Field>
                <Field
                  label="City"
                  htmlFor="onboarding-city"
                  required
                  error={fieldErrors.city}
                  hint="Used for nearby test centers and distance sorting."
                >
                  <Select
                    id="onboarding-city"
                    name="city"
                    value={city}
                    onChange={(event) => updateCity(event.target.value)}
                    disabled={saving}
                    invalid={Boolean(fieldErrors.city)}
                  >
                    <option value="">Choose your city</option>
                    {cityOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div className="flex items-start gap-2 rounded-2xl bg-indigo-soft/60 px-3 py-2.5 text-[12px] leading-5 text-muted">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-indigo" aria-hidden />
                  <span>Your city is only used for center distance. You can change it later in Profile.</span>
                </div>
              </div>
            ) : null}

            {step === 1 ? (
              <div className="space-y-4">
                <Field
                  label="Target band"
                  htmlFor="onboarding-band"
                  required
                  error={fieldErrors.targetBand}
                  hint="Aim for the band your university or visa needs."
                >
                  <Select
                    id="onboarding-band"
                    name="targetBand"
                    value={targetBand}
                    onChange={(event) => {
                      setTargetBand(event.target.value);
                      setFieldErrors((current) => {
                        if (!current.targetBand) return current;
                        const next = { ...current };
                        delete next.targetBand;
                        return next;
                      });
                    }}
                    disabled={saving}
                    invalid={Boolean(fieldErrors.targetBand)}
                  >
                    {BAND_OPTIONS.map((band) => (
                      <option key={band} value={band}>
                        {formatBand(band)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field
                  label="Exam date"
                  required
                  error={fieldErrors.examDate}
                  hint="Your Home countdown uses this date."
                >
                  <DatePicker
                    value={examDate}
                    onChange={(value) => {
                      setExamDate(value);
                      setFieldErrors((current) => {
                        if (!current.examDate) return current;
                        const next = { ...current };
                        delete next.examDate;
                        return next;
                      });
                    }}
                    placeholder="Choose your test date"
                    ariaLabel="Choose exam date"
                    disabledBefore={new Date()}
                  />
                </Field>
                <div className="flex items-start gap-2 rounded-2xl bg-indigo-soft/60 px-3 py-2.5 text-[12px] leading-5 text-muted">
                  <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-indigo" aria-hidden />
                  <span>Pick the date printed on your test booking. You can move it later.</span>
                </div>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="space-y-3">
                <p className="text-sm leading-6 text-muted">
                  Set an honest starting band for each skill. These are your baseline, not your target.
                </p>
                {SKILLS.map((skill) => (
                  <SkillStepper
                    key={skill.key}
                    label={skill.label}
                    hint={skill.hint}
                    value={baselines[skill.key]}
                    onChange={(value) =>
                      setBaselines((current) => ({ ...current, [skill.key]: value }))
                    }
                    disabled={saving}
                  />
                ))}
                <div className="rounded-2xl border border-rule bg-paper px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">Ready to save</p>
                      <p className="mt-0.5 text-sm text-ink">
                        Target band{' '}
                        <span className="font-semibold tabular">{formatBand(Number(targetBand))}</span>
                        {' · '}
                        Exam {examDate ? formatDate(examDate) : '—'}
                      </p>
                    </div>
                    <Badge tone="marigold">On track</Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-muted">
                    {city} · {SKILLS.map((skill) => `${skill.label.slice(0, 3)} ${formatBand(baselines[skill.key])}`).join(' / ')}
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          {error ? (
            <div className="mt-4">
              <InlineError>{error}</InlineError>
            </div>
          ) : null}

          <div className="mt-6 flex items-center justify-between gap-3 border-t border-rule pt-4">
            {step > 0 ? (
              <Button type="button" variant="ghost" onClick={goBack} disabled={saving} leading={<ArrowLeft className="h-4 w-4" aria-hidden />}>
                Back
              </Button>
            ) : (
              <span />
            )}
            {step < 2 ? (
              <Button type="button" onClick={goNext} trailing={<ArrowRight className="h-4 w-4" aria-hidden />}>
                Next
              </Button>
            ) : (
              <Button type="button" onClick={() => void finish()} loading={saving} trailing={<Check className="h-4 w-4" aria-hidden />}>
                Save and open workbook
              </Button>
            )}
          </div>
        </Card>

        <p className="mt-4 text-center text-[12px] text-muted">
          You can change your name, city, target and exam date later in Profile.
        </p>
      </main>
    </div>
  );
}
