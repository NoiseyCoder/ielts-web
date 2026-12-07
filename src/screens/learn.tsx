import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams, useParams } from 'react-router-dom';
import { ArrowRight, Clock3, Play } from 'lucide-react';
import { PageHeader, Screen } from '../components/app/AppShell';
import { Badge, Button, Card, EmptyState, ErrorState, Pagination, ProgressBar, SkeletonCard, Tabs } from '../components/design';
import { api } from '../lib/api';
import { formatDuration } from '../lib/format';
import type { Lesson, Paginated } from '../lib/types';

const PAGE_SIZE = 6;
const SKILLS = [
  { value: 'all', label: 'All skills' },
  { value: 'Reading', label: 'Reading' },
  { value: 'Listening', label: 'Listening' },
  { value: 'Writing', label: 'Writing' },
  { value: 'Speaking', label: 'Speaking' },
];

interface YouTubePlayer {
  getCurrentTime: () => number;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  destroy: () => void;
}
interface YouTubeApi {
  Player: new (target: HTMLElement, options: {
    events: {
      onReady: (event: { target: YouTubePlayer }) => void;
      onStateChange: (event: { data: number; target: YouTubePlayer }) => void;
    };
  }) => YouTubePlayer;
}
declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let youtubeApiPromise: Promise<YouTubeApi> | null = null;
function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!youtubeApiPromise) {
    youtubeApiPromise = new Promise((resolve, reject) => {
      const previousCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previousCallback?.();
        if (window.YT?.Player) resolve(window.YT);
        else reject(new Error('The YouTube player could not start.'));
      };
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => reject(new Error('The YouTube player could not load.'));
      document.head.appendChild(script);
    });
  }
  return youtubeApiPromise;
}

export function LearnScreen() {
  const [searchParams, setSearchParams] = useSearchParams();
  const skillParam = searchParams.get('skill') || 'all';
  const skill = SKILLS.some((item) => item.value === skillParam) ? skillParam : 'all';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const [data, setData] = useState<Paginated<Lesson> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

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
    const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), skill });
    api.get<Paginated<Lesson>>(`/api/lessons?${query.toString()}`)
      .then((response) => { if (active) setData(response); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Lessons could not load.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, skill, reload]);

  const changeSkill = (value: string) => updateQuery({ skill: value, page: '1' });
  const changePage = (nextPage: number) => updateQuery({ page: String(nextPage) });

  return (
    <Screen>
      <PageHeader title="Learn" subtitle="Short lessons for the strategies behind each IELTS skill." />
      <section aria-label="Filter lessons by skill">
        <Tabs items={SKILLS} value={skill} onChange={changeSkill} />
      </section>
      <section className="mt-6" aria-label="Lessons">
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 className="font-display text-[24px] leading-tight text-ink">Lessons</h2>
          {data ? <p className="text-[12px] text-muted">{data.total} {data.total === 1 ? 'lesson' : 'lessons'}</p> : null}
        </div>
        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 3 }).map((_, index) => <SkeletonCard key={index} />)}</div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => setReload((value) => value + 1)} />
        ) : data?.items.length ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.items.map((lesson) => {
                const thumbnail = lesson.thumbnailUrl || `https://i.ytimg.com/vi/${encodeURIComponent(lesson.youtubeId)}/hqdefault.jpg`;
                const percent = lesson.durationSeconds ? Math.min(100, (lesson.progress.positionSeconds / lesson.durationSeconds) * 100) : lesson.progress.completed ? 100 : 0;
                return (
                  <Link key={lesson.id} to={`/learn/${lesson.id}`} className="group block rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo">
                    <Card interactive className="h-full overflow-hidden p-0 transition-transform group-hover:-translate-y-0.5">
                      <div className="relative aspect-video overflow-hidden bg-indigo-soft">
                        <img src={thumbnail} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
                        <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-ink/85 px-2.5 py-1 text-[11px] font-semibold text-paper"><Clock3 className="h-3.5 w-3.5" aria-hidden />{formatDuration(lesson.durationSeconds)}</span>
                      </div>
                      <div className="p-5">
                        <div className="mb-2 flex flex-wrap items-center gap-2"><Badge>{lesson.skill}</Badge><span className="text-[12px] text-muted">{lesson.topic}</span></div>
                        <h3 className="font-display text-[21px] leading-tight text-ink">{lesson.title}</h3>
                        <p className="mt-2 line-clamp-2 text-[13px] leading-5 text-muted">{lesson.description}</p>
                        <ProgressBar value={percent} tone={lesson.progress.completed ? 'forest' : 'marigold'} label={lesson.progress.completed ? 'Completed' : percent > 0 ? 'Your progress' : 'Not started'} className="mt-4" />
                        <div className="mt-4 flex items-center justify-between border-t border-rule pt-3 text-[12px] font-semibold text-indigo">
                          <span>{lesson.progress.completed ? 'Review lesson' : lesson.progress.positionSeconds > 0 ? 'Continue lesson' : 'Watch lesson'}</span>
                          <ArrowRight className="h-4 w-4" aria-hidden />
                        </div>
                      </div>
                    </Card>
                  </Link>
                );
              })}
            </div>
            <Pagination page={data.page} totalPages={data.totalPages} onChange={changePage} className="mt-5" />
          </>
        ) : (
          <EmptyState title="No lessons for this skill" description="Choose another skill to find a lesson." />
        )}
      </section>
    </Screen>
  );
}

export function LessonScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [position, setPosition] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [progressError, setProgressError] = useState('');
  const [saving, setSaving] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const intervalRef = useRef<number | null>(null);
  const positionRef = useRef(0);
  const completedRef = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.get<{ lesson: Lesson }>(`/api/lessons/${encodeURIComponent(id)}`)
      .then(({ lesson: loaded }) => {
        if (!active) return;
        setLesson(loaded);
        setPosition(loaded.progress?.positionSeconds || 0);
        positionRef.current = loaded.progress?.positionSeconds || 0;
        setCompleted(Boolean(loaded.progress?.completed));
        completedRef.current = Boolean(loaded.progress?.completed);
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'This lesson could not load.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, reload]);

  const saveProgress = useCallback(async (markComplete = false) => {
    if (!lesson) return;
    const playerPosition = playerRef.current?.getCurrentTime();
    const nextPosition = Math.max(0, Math.floor(Number.isFinite(playerPosition) ? playerPosition as number : positionRef.current));
    positionRef.current = nextPosition;
    setPosition(nextPosition);
    setSaving(true);
    setProgressError('');
    try {
      await api.post(`/api/lessons/${encodeURIComponent(lesson.id)}/progress`, { positionSeconds: nextPosition, completed: markComplete || completedRef.current });
      if (markComplete) {
        completedRef.current = true;
        setCompleted(true);
      }
    } catch (cause: unknown) {
      setProgressError(cause instanceof Error ? cause.message : 'Progress could not be saved. Sign in and try again.');
    } finally {
      setSaving(false);
    }
  }, [lesson]);

  useEffect(() => {
    if (!lesson || !iframeRef.current) return;
    let disposed = false;
    loadYouTubeApi().then((youtube) => {
      if (disposed || !iframeRef.current) return;
      const player = new youtube.Player(iframeRef.current, {
        events: {
          onReady: (event) => {
            playerRef.current = event.target;
            if (positionRef.current > 0) event.target.seekTo(positionRef.current, true);
          },
          onStateChange: (event) => {
            if (event.data === 1) {
              if (intervalRef.current != null) window.clearInterval(intervalRef.current);
              intervalRef.current = window.setInterval(() => { void saveProgress(false); }, 15000);
            } else {
              if (intervalRef.current != null) window.clearInterval(intervalRef.current);
              intervalRef.current = null;
              if (event.data === 0) void saveProgress(true);
              else if (event.data === 2) void saveProgress(false);
            }
          },
        },
      });
      playerRef.current = player;
    }).catch((cause: unknown) => {
      if (!disposed) setProgressError(cause instanceof Error ? cause.message : 'Playback progress is unavailable.');
    });
    return () => {
      disposed = true;
      if (intervalRef.current != null) window.clearInterval(intervalRef.current);
      intervalRef.current = null;
      const player = playerRef.current;
      if (player) {
        const current = Math.max(0, Math.floor(player.getCurrentTime() || positionRef.current));
        void api.post(`/api/lessons/${encodeURIComponent(lesson.id)}/progress`, { positionSeconds: current, completed: completedRef.current }).catch(() => undefined);
        player.destroy();
        playerRef.current = null;
      }
    };
  }, [lesson, saveProgress]);

  const markComplete = async () => {
    await saveProgress(true);
  };

  if (loading) return <Screen><PageHeader title="Lesson" back={() => navigate('/learn')} /><SkeletonCard /></Screen>;
  if (error || !lesson) return <Screen><PageHeader title="Lesson" back={() => navigate('/learn')} /><ErrorState message={error || 'This lesson could not load.'} onRetry={() => setReload((value) => value + 1)} /></Screen>;

  const percent = lesson.durationSeconds ? Math.min(100, (position / lesson.durationSeconds) * 100) : completed ? 100 : 0;
  const embedUrl = `https://www.youtube.com/embed/${encodeURIComponent(lesson.youtubeId)}?enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}&rel=0`;

  return (
    <Screen>
      <PageHeader title="Lesson" back={() => navigate('/learn')} />
      <div className="mx-auto max-w-4xl">
        <div className="overflow-hidden rounded-card border border-rule bg-paper">
          <div className="aspect-video bg-ink">
            <iframe ref={iframeRef} src={embedUrl} title={lesson.title} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen className="h-full w-full" />
          </div>
          <div className="p-5 sm:p-7">
            <div className="flex flex-wrap items-center gap-2"><Badge>{lesson.skill}</Badge><Badge tone="neutral">{lesson.topic}</Badge><span className="inline-flex items-center gap-1.5 text-[12px] text-muted"><Clock3 className="h-4 w-4" aria-hidden />{formatDuration(lesson.durationSeconds)}</span></div>
            <h1 className="mt-3 font-display text-[30px] leading-tight text-ink">{lesson.title}</h1>
            <p className="mt-3 max-w-3xl whitespace-pre-wrap text-sm leading-6 text-muted">{lesson.description}</p>
            <ProgressBar value={percent} max={100} tone={completed ? 'forest' : 'marigold'} label={completed ? 'Lesson completed' : position > 0 ? `Saved at ${formatDuration(position)}` : 'Not started'} className="mt-6" />
            {progressError ? <p role="status" className="mt-3 text-[13px] text-danger">{progressError}</p> : null}
            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[12px] text-muted">{saving ? 'Saving progress…' : completed ? 'Your progress is complete.' : 'Progress saves while the video is playing.'}</p>
              <Button onClick={() => { void markComplete(); }} disabled={completed} leading={<Play className="h-4 w-4" />}>{completed ? 'Completed' : 'Mark complete'}</Button>
            </div>
          </div>
        </div>
      </div>
    </Screen>
  );
}
