import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Headphones,
  MapPin,
  MessageCircle,
  Mic,
  PenLine,
  Sparkles,
  ThumbsUp,
  TrendingUp,
} from 'lucide-react';
import { PageHeader, Screen } from '../components/app/AppShell';
import {
  Avatar,
  Badge,
  BandScale,
  Button,
  Card,
  ErrorState,
  ProgressBar,
  SectionHeader,
  SkeletonCard,
  Stat,
} from '../components/design';
import { api } from '../lib/api';
import { formatBand, formatBdt, relativeTime, roundBand } from '../lib/format';
import { CountUp, usePageReveal } from '../lib/gsap';
import { useSession } from '../lib/session';
import type { Attempt, Center, Paginated, Post, Stats } from '../lib/types';

const skillMeta = {
  READING: { label: 'Reading', detail: 'Passages and timed sets', icon: BookOpen },
  LISTENING: { label: 'Listening', detail: 'Audio and transfer', icon: Headphones },
  WRITING: { label: 'Writing', detail: 'Task 1 and Task 2', icon: PenLine },
  SPEAKING: { label: 'Speaking', detail: 'Parts 1–3', icon: Mic },
} as const;

type SkillKind = keyof typeof skillMeta;

export function HomeScreen() {
  const { user } = useSession();
  const navigate = useNavigate();
  const revealRef = usePageReveal<HTMLDivElement>();
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [center, setCenter] = useState<Center | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const [attemptResult, postResult, centerResult, statsResult] = await Promise.allSettled([
      api.get<{ items: Attempt[] }>('/api/practice/attempts/me'),
      api.get<Paginated<Post>>('/api/posts?page=1&pageSize=2'),
      api.get<Paginated<Center>>('/api/centers?page=1&pageSize=1'),
      api.get<Stats>('/api/stats'),
    ]);
    if (attemptResult.status === 'fulfilled') setAttempts(attemptResult.value.items);
    if (postResult.status === 'fulfilled') setPosts(postResult.value.items);
    if (centerResult.status === 'fulfilled') setCenter(centerResult.value.items[0] || null);
    if (statsResult.status === 'fulfilled') setStats(statsResult.value);
    const failures = [attemptResult, postResult, centerResult, statsResult].filter((result) => result.status === 'rejected').length;
    if (failures === 4) setError('The workbook could not reach the server. Check your connection and try again.');
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const latestBySkill = useMemo(() => {
    const map = new Map<string, Attempt>();
    for (const attempt of attempts) {
      if (!map.has(attempt.kind)) map.set(attempt.kind, attempt);
    }
    return map;
  }, [attempts]);

  const bands = useMemo(
    () =>
      (Object.keys(skillMeta) as SkillKind[])
        .map((kind) => latestBySkill.get(kind)?.band)
        .filter((band): band is number => typeof band === 'number' && band > 0),
    [latestBySkill],
  );
  const currentBand = bands.length ? roundBand(bands.reduce((sum, band) => sum + band, 0) / bands.length) : null;
  const gap = user ? user.targetBand - (currentBand ?? 0) : 0;
  const weakest = useMemo(() => {
    const entries = (Object.keys(skillMeta) as SkillKind[])
      .map((kind) => ({ kind, band: latestBySkill.get(kind)?.band ?? 0 }))
      .filter((entry) => entry.band > 0);
    entries.sort((a, b) => a.band - b.band);
    return entries[0] || null;
  }, [latestBySkill]);

  if (!user) return null;

  const daysLeft = user.examDate
    ? Math.ceil((new Date(`${user.examDate}T12:00:00`).getTime() - Date.now()) / 86_400_000)
    : null;
  const countdown =
    daysLeft == null
      ? 'Set your exam date in Profile'
      : daysLeft > 1
        ? `${daysLeft} days until your exam`
        : daysLeft === 1
          ? 'Your exam is tomorrow'
          : 'Your exam date has passed';

  const action = latestBySkill.size === 0
    ? { title: 'Take your first timed passage', detail: 'Twenty minutes. One reading passage. One honest score.', cta: 'Start a reading set' }
    : weakest && weakest.band < user.targetBand
      ? { title: `Close the ${skillMeta[weakest.kind].label.toLowerCase()} gap`, detail: `Your latest ${skillMeta[weakest.kind].label.toLowerCase()} band is ${formatBand(weakest.band)}. Target ${formatBand(user.targetBand)}.`, cta: 'Open practice' }
      : { title: 'Protect the band you have', detail: 'One timed section today keeps the habit alive.', cta: 'Open practice' };

  return (
    <Screen>
      <div ref={revealRef}>
        <PageHeader
          overline="Assalamu alaikum"
          title={user.displayName.split(' ')[0]}
          subtitle={countdown}
          action={
            <Link to="/profile" aria-label="Open profile" className="block rounded-full">
              <Avatar name={user.displayName} src={user.avatarUrl} size="lg" />
            </Link>
          }
        />

        {error ? <ErrorState message={error} onRetry={load} /> : null}

        {loading ? (
          <div className="space-y-3">
            <SkeletonCard lines={3} />
            <SkeletonCard lines={2} />
          </div>
        ) : (
          <div className="space-y-6">
            <Card className="relative overflow-hidden p-5 sm:p-6" data-reveal>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Your band</p>
                  <div className="relative mt-1 inline-block">
                    <span className="absolute inset-x-[-8px] bottom-2 h-3 -rotate-1 rounded-sm bg-marigold-soft" aria-hidden />
                    <span className="relative font-display text-[58px] leading-none tabular text-ink">
                      {currentBand != null ? <CountUp value={currentBand} decimals={1} /> : '—'}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted">
                    Target <span className="font-semibold tabular text-ink">{formatBand(user.targetBand)}</span>
                    {currentBand != null ? ` · ${gap > 0 ? `${gap.toFixed(1)} to go` : 'on target'}` : ' · take a test to set a baseline'}
                  </p>
                </div>
                <Badge tone={currentBand != null && gap <= 0 ? 'forest' : 'marigold'}>
                  {currentBand != null && gap <= 0 ? 'On target' : 'In progress'}
                </Badge>
              </div>
              <BandScale current={currentBand} target={user.targetBand} className="mt-5" />
              <div className="mt-5 flex flex-wrap gap-2">
                <Button onClick={() => navigate('/practice')} trailing={<ArrowRight className="h-4 w-4" />}>
                  Continue practice
                </Button>
                <Button variant="secondary" onClick={() => navigate('/progress')} leading={<TrendingUp className="h-4 w-4" />}>
                  Progress
                </Button>
              </div>
            </Card>

            <Card className="border-indigo bg-indigo p-5 text-paper sm:p-6" data-reveal>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-paper/60">Today</p>
              <h2 className="mt-1 text-2xl text-paper">{action.title}</h2>
              <p className="mt-1 max-w-lg text-sm text-paper/70">{action.detail}</p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button variant="secondary" onClick={() => navigate('/practice')} className="border-paper/20 bg-paper text-ink">
                  {action.cta}
                </Button>
                <button type="button" onClick={() => navigate('/coach')} className="inline-flex h-11 items-center gap-1.5 rounded-field px-3 text-sm font-semibold text-paper/80 hover:text-paper">
                  <Sparkles className="h-4 w-4" /> Ask the coach
                </button>
              </div>
            </Card>

            <section data-reveal>
              <SectionHeader
                overline="Four skills"
                title="Where you stand"
                action={
                  <Link to="/practice" className="inline-flex min-h-11 items-center gap-1 text-[13px] font-semibold text-indigo">
                    All practice <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              />
              <div className="grid grid-cols-2 gap-3">
                {(Object.keys(skillMeta) as SkillKind[]).map((kind) => {
                  const meta = skillMeta[kind];
                  const Icon = meta.icon;
                  const band = latestBySkill.get(kind)?.band ?? null;
                  return (
                    <Link key={kind} to="/practice" className="block rounded-card">
                      <Card interactive className="h-full p-4">
                        <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-full bg-[#efe8da] text-indigo">
                          <Icon className="h-4 w-4" />
                        </div>
                        <p className="text-sm font-semibold text-ink">{meta.label}</p>
                        <p className="text-[11px] text-muted">{meta.detail}</p>
                        <div className="mt-3 flex items-end justify-between">
                          <span className="font-display text-2xl leading-none tabular text-ink">{formatBand(band)}</span>
                          <span className="text-[10px] font-semibold text-muted">of {formatBand(user.targetBand)}</span>
                        </div>
                        <ProgressBar value={band ?? 0} max={user.targetBand} tone="marigold" className="mt-2" label="" />
                      </Card>
                    </Link>
                  );
                })}
              </div>
            </section>

            <section data-reveal>
              <SectionHeader
                overline="Live from the community"
                title="Notes from other candidates"
                action={
                  <Link to="/community" className="inline-flex min-h-11 items-center gap-1 text-[13px] font-semibold text-indigo">
                    Open feed <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              />
              <div className="space-y-2">
                {posts.length === 0 ? (
                  <Card className="p-4 text-sm text-muted">No posts yet. Start the first discussion.</Card>
                ) : (
                  posts.map((post) => (
                    <Link key={post.id} to={`/community/${post.id}`} className="block rounded-card">
                      <Card interactive className="p-4">
                        <div className="mb-2 flex items-center gap-2">
                          <Avatar name={post.author.displayName} src={post.author.avatarUrl} size="sm" />
                          <span className="text-[12px] font-semibold text-ink">{post.author.displayName}</span>
                          <span className="text-[11px] text-muted">· {relativeTime(post.createdAt)}</span>
                        </div>
                        <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink">{post.title}</p>
                        <div className="mt-2 flex items-center gap-3 text-[11px] text-muted">
                          <span className="inline-flex items-center gap-1"><ThumbsUp className="h-3.5 w-3.5" /> {post.likeCount}</span>
                          <span className="inline-flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" /> {post.commentCount}</span>
                          <span className="ml-auto inline-flex items-center gap-1"><Badge tone="neutral">{post.skill}</Badge></span>
                        </div>
                      </Card>
                    </Link>
                  ))
                )}
              </div>
            </section>

            <div className="grid gap-3 sm:grid-cols-2" data-reveal>
              <Link to="/centers" className="block rounded-card">
                <Card interactive className="h-full p-5">
                  <div className="flex items-start justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-info-soft text-info">
                      <MapPin className="h-4 w-4" />
                    </div>
                    <Badge tone={center && center.seats > 0 ? 'forest' : 'danger'}>{center ? `${center.seats} seats` : 'Find a center'}</Badge>
                  </div>
                  <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Nearby practice</p>
                  <p className="mt-1 text-lg leading-tight text-ink">{center?.name || 'Partner centers'}</p>
                  <p className="mt-0.5 text-[12px] text-muted">{center ? `${center.city} · ${formatBdt(center.priceBdt)}` : 'Read reviews and book a mock sitting.'}</p>
                </Card>
              </Link>
              <Link to="/coach" className="block rounded-card">
                <Card interactive className="h-full border-marigold/40 bg-marigold-soft/40 p-5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-paper text-ink">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">AI study coach</p>
                  <p className="mt-1 text-lg leading-tight text-ink">Need a seven-day plan?</p>
                  <p className="mt-0.5 text-[12px] text-muted">Tell the coach your target and the skill you want to fix.</p>
                </Card>
              </Link>
            </div>

            {stats ? (
              <div className="grid grid-cols-3 gap-2" data-reveal>
                <Stat label="Posts" value={stats.posts} />
                <Stat label="Comments" value={stats.comments} />
                <Stat label="App rating" value={`${stats.appRating.average.toFixed(1)}/5`} hint={`${stats.appRating.count} ratings`} />
              </div>
            ) : null}

            <p className="pb-2 text-center text-[11px] text-muted">
              <CalendarDays className="mr-1 inline h-3 w-3" />
              {user.examDate ? `Exam ${user.examDate}` : 'Add an exam date in Profile'} · IELTS Prep BD
            </p>
          </div>
        )}
      </div>
    </Screen>
  );
}
