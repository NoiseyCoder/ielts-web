import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, EmptyState, ErrorState, Skeleton, StarRating, Tabs } from '../components/design';
import { PageHeader, Screen } from '../components/app/AppShell';
import { BandScale } from '../components/design';
import { formatBand, formatDate } from '../lib/format';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import type { Attempt, RatingSummary, Stats } from '../lib/types';
const BandPredictor = lazy(() =>
  import('../features/progress/BandPredictor').then((module) => ({ default: module.BandPredictor })),
);

const skills = ['READING', 'LISTENING', 'WRITING', 'SPEAKING'];
const skillLabels: Record<string, string> = {
  READING: 'Reading',
  LISTENING: 'Listening',
  WRITING: 'Writing',
  SPEAKING: 'Speaking',
};

function downloadReport() {
  const bridge = (window as Window & {
    AndroidDownload?: { saveReport?: (url: string) => void };
  }).AndroidDownload;
  if (bridge?.saveReport) {
    bridge.saveReport(`${window.location.origin}/api/reports/progress.pdf`);
    return;
  }
  window.location.assign('/api/reports/progress.pdf');
}

export function ProgressScreen() {
  const navigate = useNavigate();
  const { user } = useSession();
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [rating, setRating] = useState<RatingSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('progress');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [attemptData, statsData, ratingData] = await Promise.all([
        api.get<{ items: Attempt[] }>('/api/practice/attempts/me'),
        api.get<Stats>('/api/stats'),
        api.get<RatingSummary>('/api/ratings/app/ielts-prep-bd'),
      ]);
      setAttempts(attemptData.items);
      setStats(statsData);
      setRating(ratingData);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Progress could not be loaded. Try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const latestBySkill = useMemo(() => skills.map((skill) => ({
    skill,
    attempt: attempts.find((attempt) => attempt.kind.toUpperCase() === skill),
  })), [attempts]);
  const bandAttempts = attempts.slice(0, 8).reverse();
  const latestAverage = latestBySkill.reduce((sum, item) => sum + (item.attempt?.band ?? 0), 0)
    / Math.max(1, latestBySkill.filter((item) => item.attempt).length);
  const targetGap = user ? user.targetBand - latestAverage : null;

  return (
    <Screen>
      <PageHeader title="Your progress" subtitle="Track recent bands and choose your next practice." />

      {error ? <ErrorState message={error} onRetry={() => void loadData()} /> : null}

      <Tabs
        items={[{ value: 'progress', label: 'Progress' }, { value: 'erd', label: 'ERD' }]}
        value={tab}
        onChange={setTab}
        className="mb-5"
      />

      {tab === 'erd' ? (
        <section aria-label="Entity relationship diagram">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[22px] leading-tight text-ink">Database ERD</h2>
                <p className="mt-1 text-sm text-muted">Open the diagram or download the printable PDF.</p>
              </div>
              <a href="/ERD.pdf" download className="inline-flex min-h-11 items-center rounded-field border border-rule bg-paper px-4 text-sm font-semibold text-ink underline-offset-4 hover:bg-bone focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo">
                Download ERD PDF
              </a>
            </div>
            <iframe src="/ERD.svg" title="IELTS Prep BD database entity relationship diagram" className="mt-5 h-[65vh] min-h-96 w-full rounded-card border border-rule bg-paper" />
            <a href="/ERD.svg" target="_blank" rel="noreferrer" className="mt-3 inline-block min-h-11 pt-3 text-sm font-semibold text-indigo underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo">
              Open SVG in a new tab
            </a>
          </Card>
        </section>
      ) : (
        <div className="space-y-5">
          {loading ? (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24 sm:col-span-1 col-span-2" />
              </div>
              <Skeleton className="h-56" />
            </>
          ) : !error ? (
            <>
              <section className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Progress summary">
                <Card className="p-4">
                  <p className="text-xs font-semibold text-muted">Latest average band</p>
                  <p className="mt-1 text-2xl font-semibold tabular text-ink">{attempts.length ? formatBand(latestAverage) : '—'}</p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs font-semibold text-muted">Your attempts</p>
                  <p className="mt-1 text-2xl font-semibold tabular text-ink">{attempts.length}</p>
                </Card>
                <Card className="col-span-2 p-4 sm:col-span-1">
                  <p className="text-xs font-semibold text-muted">Target band</p>
                  <p className="mt-1 text-2xl font-semibold tabular text-ink">{user ? formatBand(user.targetBand) : '—'}</p>
                  <p className="text-xs text-muted">{attempts.length && targetGap != null ? (targetGap > 0 ? `${formatBand(targetGap)} to go` : 'Target reached') : 'Set in your profile'}</p>
                </Card>
              </section>

              <Card>
                <h2 className="text-[22px] leading-tight text-ink">Latest band by skill</h2>
                <div className="mt-4 space-y-4">
                  {latestBySkill.map(({ skill, attempt }) => (
                    <div key={skill} className="grid gap-1 sm:grid-cols-[100px_minmax(0,1fr)] sm:items-center">
                      <div className="flex items-baseline justify-between gap-3 sm:block">
                        <h3 className="text-sm font-semibold text-ink">{skillLabels[skill]}</h3>
                        <span className="text-sm font-semibold tabular text-ink">{attempt ? formatBand(attempt.band) : '—'}</span>
                      </div>
                      {attempt ? <BandScale current={attempt.band} target={user?.targetBand} /> : <p className="py-2 text-sm text-muted">No attempt yet</p>}
                    </div>
                  ))}
                </div>
              </Card>

              <Card>
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-[22px] leading-tight text-ink">Attempt trend</h2>
                  <span className="text-xs text-muted">Recent bands</span>
                </div>
                {bandAttempts.length ? (
                  <div className="mt-4 overflow-x-auto">
                    <svg viewBox="0 0 360 160" role="img" aria-label="Bar chart of recent attempt bands from oldest to newest" className="h-40 min-w-[360px] w-full">
                      <title>Recent IELTS attempt bands</title>
                      <line x1="20" y1="124" x2="350" y2="124" className="stroke-rule" strokeWidth="1" />
                      {bandAttempts.map((attempt, index) => {
                        const x = 28 + index * 40;
                        const height = Math.max(4, attempt.band / 9 * 96);
                        return (
                          <g key={attempt.id}>
                            <rect x={x} y={124 - height} width="22" height={height} rx="4" className="fill-marigold" />
                            <text x={x + 11} y="139" textAnchor="middle" className="fill-muted text-[9px]">{formatDate(attempt.createdAt, { day: '2-digit', month: 'short' })}</text>
                            <title>{`${skillLabels[attempt.kind.toUpperCase()] || attempt.kind}: band ${formatBand(attempt.band)}, ${formatDate(attempt.createdAt)}`}</title>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                ) : (
                  <EmptyState title="Sit one test to start your trend" description="Your completed practice attempts will appear here." action={<Button onClick={() => navigate('/practice')}>Browse practice</Button>} />
                )}
              </Card>

              <Card>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-[22px] leading-tight text-ink">App rating</h2>
                    <p className="mt-1 text-sm text-muted">What learners think of IELTS Prep BD.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StarRating value={rating?.average ?? stats?.appRating.average ?? 0} readOnly label="Average app rating" />
                    <span className="text-sm font-semibold tabular text-ink">{(rating?.average ?? stats?.appRating.average ?? 0).toFixed(1)}</span>
                    <span className="text-xs text-muted">({rating?.count ?? stats?.appRating.count ?? 0})</span>
                  </div>
                </div>
              </Card>

              <Suspense fallback={<Card><div className="flex items-center gap-3 text-sm text-muted"><Skeleton className="h-6 w-6 rounded-full" /> Loading the on-device band model…</div></Card>}>
                <BandPredictor />
              </Suspense>

              <Card>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-[22px] leading-tight text-ink">Progress report</h2>
                    <p className="mt-1 text-sm text-muted">A Crystal-style grouped PDF with bands, attempts and study activity.</p>
                  </div>
                  <Button
                    onClick={downloadReport}
                    aria-label="Download progress report PDF"
                  >
                    Download report
                  </Button>
                </div>
              </Card>
            </>
          ) : null}
        </div>
      )}
    </Screen>
  );
}
