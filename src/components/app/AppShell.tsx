import { useEffect, useRef, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { BookOpen, House, MessagesSquare, PlaySquare, Sparkles, UserRound } from 'lucide-react';
import { cn } from '../../lib/cn';
import { prefersReducedMotion } from '../../lib/gsap';
import { useSession } from '../../lib/session';
import { Avatar } from '../design';
import { formatBand } from '../../lib/format';
import gsap from 'gsap';

const navItems = [
  { to: '/', label: 'Home', icon: House },
  { to: '/community', label: 'Community', icon: MessagesSquare },
  { to: '/practice', label: 'Practice', icon: BookOpen },
  { to: '/learn', label: 'Learn', icon: PlaySquare },
  { to: '/profile', label: 'Profile', icon: UserRound },
];

export function AppShell() {
  const location = useLocation();
  const hideNav = location.pathname.startsWith('/practice/test/') || location.pathname.startsWith('/auth');
  return (
    <div className="min-h-screen bg-bone">
      <div className="mx-auto flex min-h-screen w-full max-w-[1280px]">
        <SideRail />
        <main className={cn('min-w-0 flex-1', hideNav ? 'pb-0' : 'pb-24 lg:pb-8')}>
          <PageTransition />
        </main>
      </div>
      {!hideNav ? <BottomNav /> : null}
    </div>
  );
}

export function PageTransition() {
  const location = useLocation();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (!ref.current || prefersReducedMotion()) return;
    const tween = gsap.fromTo(ref.current, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.24, ease: 'power2.out', clearProps: 'transform,opacity' });
    return () => {
      tween.kill();
    };
  }, [location.pathname]);
  return (
    <div ref={ref} className="route-enter">
      <Outlet />
    </div>
  );
}

export function Screen({ children, className, wide = false }: { children: ReactNode; className?: string; wide?: boolean }) {
  return <div className={cn('mx-auto w-full px-5 py-6 sm:px-6 lg:px-8 lg:py-8', wide ? 'max-w-[1280px]' : 'max-w-[1120px]', className)}>{children}</div>;
}

export function PageHeader({
  title,
  subtitle,
  overline,
  back,
  action,
}: {
  title: string;
  subtitle?: string;
  overline?: string;
  back?: () => void;
  action?: ReactNode;
}) {
  return (
    <header className="mb-5 flex items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          {back ? (
            <button type="button" onClick={back} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-muted hover:bg-[#efe8da] hover:text-ink" aria-label="Go back">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
            </button>
          ) : null}
          {overline ? <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">{overline}</p> : null}
        </div>
        <h1 className="mt-1 text-[30px] leading-[1.05] text-ink sm:text-[36px]">{title}</h1>
        {subtitle ? <p className="mt-1.5 max-w-xl text-sm text-muted">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

function BottomNav() {
  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-rule bg-paper/95 backdrop-blur lg:hidden" aria-label="Primary">
      <div className="mx-auto grid max-w-md grid-cols-5 px-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cn('flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-2 text-[10px] font-semibold transition', isActive ? 'text-ink' : 'text-muted')
              }
            >
              {({ isActive }) => (
                <>
                  <span className={cn('h-1 w-1 rounded-full', isActive ? 'bg-marigold' : 'bg-transparent')} aria-hidden />
                  <Icon className={cn('h-5 w-5', isActive ? 'text-ink' : 'text-muted')} strokeWidth={isActive ? 2.2 : 1.8} />
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

function SideRail() {
  const { user } = useSession();
  return (
    <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col justify-between border-r border-rule px-5 py-6 lg:flex">
      <div>
        <NavLink to="/" className="block">
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-muted">IELTS</p>
          <p className="font-display text-[26px] leading-none text-ink">Prep BD</p>
        </NavLink>
        <nav className="mt-8 flex flex-col gap-1" aria-label="Primary">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition', isActive ? 'bg-paper text-ink shadow-[0_1px_0_rgba(28,27,24,0.04)]' : 'text-muted hover:bg-paper/60 hover:text-ink')
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={cn('h-5 w-1 rounded-full', isActive ? 'bg-marigold' : 'bg-transparent')} aria-hidden />
                    <Icon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2.2 : 1.8} />
                    {item.label}
                  </>
                )}
              </NavLink>
            );
          })}
          <NavLink
            to="/coach"
            className={({ isActive }) =>
              cn('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition', isActive ? 'bg-indigo text-paper' : 'text-indigo hover:bg-indigo-soft/60')
            }
          >
            <Sparkles className="h-[18px] w-[18px]" />
            AI coach
          </NavLink>
        </nav>
      </div>
      {user ? (
        <NavLink to="/profile" className="rounded-card border border-rule bg-paper p-3 transition hover:border-[#cdbfa9]">
          <div className="flex items-center gap-3">
            <Avatar name={user.displayName} src={user.avatarUrl} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold text-ink">{user.displayName}</p>
              <p className="text-[11px] text-muted">Target band {formatBand(user.targetBand)}</p>
            </div>
          </div>
        </NavLink>
      ) : (
        <NavLink to="/auth" className="rounded-card border border-rule bg-paper p-3 text-sm font-semibold text-indigo">
          Sign in
        </NavLink>
      )}
    </aside>
  );
}
