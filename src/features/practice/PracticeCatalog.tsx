import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, BookOpen, Clock3 } from 'lucide-react';
import { PageHeader, Screen } from '../../components/app/AppShell';
import { Badge, Button, Card, EmptyState, ErrorState, Pagination, Segmented, Select, SkeletonCard } from '../../components/design';
import { api } from '../../lib/api';
import { formatBand, formatDate } from '../../lib/format';
import { useSession } from '../../lib/session';
import type { Attempt, Paginated, PracticeSummary } from '../../lib/types';

const PAGE_SIZE = 6;
const SKILLS = [
  { value: 'all', label: 'All' },
  { value: 'reading', label: 'Reading' },
  { value: 'listening', label: 'Listening' },
  { value: 'writing', label: 'Writing' },
  { value: 'speaking', label: 'Speaking' },
];

interface AttemptsResponse {
  items: Attempt[];
}

export function PracticeCatalog() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useSession();
  const skillParam = searchParams.get('skill') || 'all';
  const skill = SKILLS.some((item) => item.value === skillParam) ? skillParam : 'all';
  const difficultyParam = searchParams.get('difficulty') || 'all';
  const difficulty = ['all', 'Easy', 'Medium', 'Hard'].includes(difficultyParam) ? difficultyParam : 'all';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const [data, setData] = useState<Paginated<PracticeSummary> | null>(null);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attemptError, setAttemptError] = useState('');
  const [reload, setReload] = useState(0);
  const [attemptReload, setAttemptReload] = useState(0);

  const updateQuery = useCallback((updates: Record<string, string>) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (!value || value === 'all' || value === '1') next.delete(key);
      else next.set(key, value);
    });
    setSearchParams(next);
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const query = new URLSearchParams({ kind: skill, difficulty, page: String(page), pageSize: String(PAGE_SIZE) });
    api.get<Paginated<PracticeSummary>>(`/api/practice?${query.toString()}`)
      .then((response) => { if (active) setData(response); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Practice tests could not load.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [skill, difficulty, page, reload]);

  useEffect(() => {
    let active = true;
    if (!user) {
      setAttempts([]);
      setAttemptError('');
      return () => { active = false; };
    }
    setAttemptError('');
    api.get<AttemptsResponse>('/api/practice/attempts/me')
      .then((response) => { if (active) setAttempts(response.items || []); })
      .catch((cause: unknown) => { if (active) setAttemptError(cause instanceof Error ? cause.message : 'Recent attempts could not load.'); });
    return () => { active = false; };
  }, [user, attemptReload]);

  const lastAttemptByTest = useMemo(() => {
    const byTest = new Map<string, Attempt>();
    attempts.forEach((attempt) => {
      if (!byTest.has(attempt.testId)) byTest.set(attempt.testId, attempt);
    });
    return byTest;
  }, [attempts]);

  const changeSkill = (value: string) => updateQuery({ skill: value, page: '1' });
  const changeDifficulty = (value: string) => updateQuery({ difficulty: value, page: '1' });
  const changePage = (nextPage: number) => updateQuery({ page: String(nextPage) });

  return (
    <Screen>
      <PageHeader title="Practice" subtitle="Choose a skill, set a difficulty and work through a timed test." />

      <section aria-label="Practice filters" className="space-y-4">
        <Segmented items={SKILLS} value={skill} onChange={changeSkill} className="w-full" />
        <div className="max-w-xs">
          <label htmlFor="practice-difficulty" className="mb-1.5 block text-[13px] font-semibold text-ink">Difficulty</label>
          <Select id="practice-difficulty" value={difficulty} onChange={(event) => changeDifficulty(event.target.value)}>
            <option value="all">All levels</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </Select>
        </div>
      </section>

      <section className="mt-7" aria-label="Practice tests">
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 className="font-display text-[24px] leading-tight text-ink">Test library</h2>
          {data ? <p className="text-[12px] text-muted">{data.total} {data.total === 1 ? 'test' : 'tests'}</p> : null}
        </div>
        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2">{Array.from({ length: 4 }).map((_, index) => <SkeletonCard key={index} />)}</div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => setReload((value) => value + 1)} />
        ) : data?.items.length ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {data.items.map((test) => {
                const attempt = lastAttemptByTest.get(test.id);
                return (
                  <Link key={test.id} to={`/practice/test/${test.id}`} className="group block rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo">
                    <Card interactive className="h-full transition-transform group-hover:-translate-y-0.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="mb-2 flex flex-wrap items-center gap-2">
                            <Badge>{test.kind.toLowerCase()}</Badge>
                            <Badge>{test.difficulty}</Badge>
                          </div>
                          <h3 className="font-display text-[22px] leading-tight text-ink">{test.title}</h3>
                          <p className="mt-1 text-sm text-muted">{test.subtitle}</p>
                        </div>
                        <span className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-soft text-indigo" aria-hidden>
                          <BookOpen className="h-5 w-5" />
                        </span>
                      </div>
                      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule pt-4 text-[12px] text-muted">
                        <span className="inline-flex items-center gap-1.5"><Clock3 className="h-4 w-4" aria-hidden />{test.timeLimitMinutes} min</span>
                        {attempt ? <span className="inline-flex items-center gap-1.5">Last band <Badge tone="marigold">{formatBand(attempt.band)}</Badge></span> : <span>No attempt yet</span>}
                        <span className="ml-auto inline-flex items-center gap-1 font-semibold text-indigo">Start <ArrowRight className="h-4 w-4" aria-hidden /></span>
                      </div>
                    </Card>
                  </Link>
                );
              })}
            </div>
            <Pagination page={data.page} totalPages={data.totalPages} onChange={changePage} className="mt-5" />
          </>
        ) : (
          <EmptyState title="No tests in this filter" description="Try another skill or difficulty to find a practice test." action={<Button variant="secondary" onClick={() => { setSearchParams((current) => { const next = new URLSearchParams(current); next.delete('skill'); next.delete('difficulty'); next.delete('page'); return next; }); }}>Clear filters</Button>} />
        )}
      </section>

      <section className="mt-8" aria-label="Recent attempts">
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 className="font-display text-[24px] leading-tight text-ink">Recent attempts</h2>
          {user ? <span className="text-[12px] text-muted">Latest first</span> : null}
        </div>
        {!user ? (
          <Card className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted">Sign in to see your recent bands and test history.</p>
            <Link to="/auth/login" className="inline-flex h-11 items-center justify-center rounded-field border border-rule bg-paper px-4 text-sm font-semibold text-ink transition hover:bg-indigo-soft/40">Sign in</Link>
          </Card>
        ) : attemptError ? (
          <ErrorState message={attemptError} onRetry={() => setAttemptReload((value) => value + 1)} />
        ) : attempts.length ? (
          <div className="divide-y divide-rule rounded-card border border-rule bg-paper px-5">
            {attempts.slice(0, 4).map((attempt) => (
              <div key={attempt.id} className="flex items-center justify-between gap-3 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{attempt.testTitle}</p>
                  <p className="mt-0.5 text-[12px] text-muted">{attempt.kind.toLowerCase()} · {formatDate(attempt.createdAt)}</p>
                </div>
                <Badge tone="marigold">Band {formatBand(attempt.band)}</Badge>
              </div>
            ))}
          </div>
        ) : (
          <Card><p className="text-sm text-muted">Your completed tests will appear here with their band scores.</p></Card>
        )}
      </section>
    </Screen>
  );
}
