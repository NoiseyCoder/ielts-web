import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Mic, Square } from 'lucide-react';
import { Badge, BandScale, Button, Card, ErrorState, Input, Modal, Paper, ProgressBar, ScoreStamp, SkeletonCard, Textarea } from '../../components/design';
import { api } from '../../lib/api';
import { formatBand } from '../../lib/format';
import { useSession } from '../../lib/session';
import type { Attempt, PracticeTest } from '../../lib/types';

type PracticeKind = 'READING' | 'LISTENING' | 'WRITING' | 'SPEAKING';
type Question = { id?: string; type?: string; prompt?: string; question?: string; options?: unknown[]; answer?: unknown };
type ChartSeries = { label?: string; values?: Array<number | string> };
type ChartData = { title?: string; caption?: string; unit?: string; categories?: string[]; series?: ChartSeries[] };
type TestPayload = Record<string, unknown> & {
  passage?: string;
  transcript?: string;
  prompt?: string;
  taskType?: string;
  minWords?: number;
  chart?: string;
  chartData?: ChartData;
  cueCard?: string;
  bullets?: string[];
  prompts?: string[];
  prepSeconds?: number;
  speakSeconds?: number;
  questions?: Question[];
  sections?: Array<{ questions?: Question[]; passage?: string; title?: string }>;
};
type PracticeResult = Pick<Attempt, 'score' | 'band' | 'timeTakenSeconds'> & { id?: string };

const DEFAULT_SECONDS: Record<PracticeKind, number> = { READING: 3600, LISTENING: 1800, WRITING: 3600, SPEAKING: 900 };
const BAND_OPTIONS = Array.from({ length: 19 }, (_, index) => (index / 2).toFixed(1));

function getQuestions(payload: TestPayload) {
  if (Array.isArray(payload.questions)) return payload.questions;
  return payload.sections?.flatMap((section) => section.questions || []) || [];
}

function questionId(question: Question, index: number) {
  return question.id || `q${index + 1}`;
}

function normalized(value: unknown) {
  return String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function selectedAnswer(question: Question, value: string) {
  const type = String(question.type || '').toLowerCase();
  if (type !== 'mcq' && type !== 'multiple-choice' && type !== 'multiple_choice') return value;
  const index = value.charCodeAt(0) - 65;
  const options = Array.isArray(question.options) ? question.options : [];
  return options[index] == null ? value : String(options[index]);
}

function expectedAnswer(question: Question) {
  const expected = String(question.answer ?? '');
  const options = Array.isArray(question.options) ? question.options.map(String) : [];
  const index = expected.toUpperCase().charCodeAt(0) - 65;
  return options[index] ?? expected;
}

function isCorrect(question: Question, value: string) {
  if (question.answer == null || value === '') return false;
  const picked = selectedAnswer(question, value);
  return normalized(picked) === normalized(expectedAnswer(question)) || normalized(value) === normalized(question.answer);
}

function bandForAccuracy(correct: number, total: number) {
  const proportion = total ? correct / total : 0;
  return Math.min(9, Math.max(4, Math.round((4 + proportion * 5) * 2) / 2));
}

function formatClock(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export function PracticePlayer() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useSession();
  const [test, setTest] = useState<PracticeTest | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [remaining, setRemaining] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [writingText, setWritingText] = useState('');
  const [selfBand, setSelfBand] = useState('6.0');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [result, setResult] = useState<PracticeResult | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [timerEpoch, setTimerEpoch] = useState(0);
  const requestInFlight = useRef(false);
  const submittedRef = useRef(false);
  const autoSubmitRef = useRef(false);
  const submitRef = useRef<(automatic?: boolean) => Promise<void>>(async () => undefined);
  const startedAtRef = useRef(Date.now());

  const load = useCallback(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    api.get<{ test: PracticeTest }>(`/api/practice/${encodeURIComponent(id)}`)
      .then(({ test: loadedTest }) => {
        if (!active) return;
        setTest(loadedTest);
        const kind = loadedTest.kind as PracticeKind;
        const seconds = Number(loadedTest.payload?.durationSeconds) || Number(loadedTest.timeLimitMinutes) * 60 || DEFAULT_SECONDS[kind] || 3600;
        setRemaining(seconds);
        startedAtRef.current = Date.now();
      })
      .catch((cause: unknown) => { if (active) setLoadError(cause instanceof Error ? cause.message : 'This test is unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  useEffect(() => load(), [load]);

  const payload = (test?.payload || {}) as TestPayload;
  const kind = (test?.kind || 'READING') as PracticeKind;
  const questions = useMemo(() => getQuestions(payload), [payload]);
  const durationSeconds = Number(payload.durationSeconds) || Number(test?.timeLimitMinutes) * 60 || DEFAULT_SECONDS[kind];
  const writingWords = useMemo(() => writingText.trim() ? writingText.trim().split(/\s+/).length : 0, [writingText]);
  const minimumWords = Number(payload.minWords) || (String(payload.taskType || '').toLowerCase().includes('task 1') ? 150 : 250);

  const submit = useCallback(async (automatic = false) => {
    if (!test || requestInFlight.current || submittedRef.current) return;
    if (!automatic && kind === 'WRITING' && writingWords < minimumWords) {
      const accepted = window.confirm(`Your response has ${writingWords} words. The suggested minimum is ${minimumWords}. Submit anyway?`);
      if (!accepted) return;
    }
    requestInFlight.current = true;
    autoSubmitRef.current = automatic;
    setSubmitting(true);
    setSubmitError('');
    const knownAnswerQuestions = questions.filter((question) => question.answer != null);
    const correct = knownAnswerQuestions.reduce((total, question, index) => {
      const originalIndex = questions.indexOf(question);
      return total + (isCorrect(question, answers[questionId(question, originalIndex)] || '') ? 1 : 0);
    }, 0);
    let score = knownAnswerQuestions.length ? correct : 0;
    let band = knownAnswerQuestions.length ? bandForAccuracy(correct, knownAnswerQuestions.length) : 4;
    const submittedAnswers: Record<string, unknown> = { ...answers };
    if (kind === 'WRITING') {
      submittedAnswers.response = writingText;
      score = writingWords;
      // Writing has no answer key: this is a length-based indicator, not an assessment of quality.
      band = Math.min(8, Math.max(4, Math.round((4 + Math.min(1, writingWords / Math.max(minimumWords, 1)) * 2) * 2) / 2));
    } else if (kind === 'SPEAKING' && !knownAnswerQuestions.length) {
      band = Number(selfBand);
      score = Math.round(band * 10);
      submittedAnswers.selfAssessedBand = band;
    }
    const timeTakenSeconds = automatic ? durationSeconds : Math.max(0, durationSeconds - remaining);
    try {
      const response = await api.post<{ attempt: Attempt }>(`/api/practice/${encodeURIComponent(test.id)}/attempts`, {
        answers: submittedAnswers,
        score,
        band,
        timeTakenSeconds,
      });
      submittedRef.current = true;
      setResult(response.attempt || { id: undefined, score, band, timeTakenSeconds });
    } catch (cause: unknown) {
      setSubmitError(cause instanceof Error ? cause.message : 'Your answers could not be submitted. Try again.');
      if (automatic) autoSubmitRef.current = true;
    } finally {
      requestInFlight.current = false;
      setSubmitting(false);
    }
  }, [answers, durationSeconds, kind, minimumWords, questions, remaining, selfBand, test, writingText, writingWords]);

  submitRef.current = submit;

  useEffect(() => {
    if (!test || result) return;
    const startedAt = startedAtRef.current;
    let interval: number | undefined;
    const tick = () => {
      const next = Math.max(0, durationSeconds - Math.floor((Date.now() - startedAt) / 1000));
      setRemaining(next);
      if (next === 0) {
        if (interval != null) window.clearInterval(interval);
        autoSubmitRef.current = true;
        void submitRef.current(true);
      }
    };
    interval = window.setInterval(tick, 1000);
    tick();
    return () => window.clearInterval(interval);
  }, [durationSeconds, result, test, timerEpoch]);

  const changeAnswer = (key: string, value: string) => setAnswers((current) => ({ ...current, [key]: value }));
  const exit = () => navigate('/practice');

  const retry = () => {
    setAnswers({});
    setWritingText('');
    setSelfBand('6.0');
    setResult(null);
    setSubmitError('');
    setSubmitting(false);
    submittedRef.current = false;
    requestInFlight.current = false;
    startedAtRef.current = Date.now();
    setRemaining(durationSeconds);
    setTimerEpoch((value) => value + 1);
  };

  if (loading) {
    return <div className="min-h-screen bg-bone px-5 py-5"><div className="mx-auto max-w-3xl"><SkeletonCard /><div className="mt-4"><SkeletonCard /></div></div></div>;
  }
  if (loadError || !test) {
    return <div className="min-h-screen bg-bone px-5 py-8"><div className="mx-auto max-w-2xl"><ErrorState message={loadError || 'This test is unavailable.'} onRetry={() => { void load(); }} /><Button variant="secondary" className="mt-4" onClick={exit} leading={<ArrowLeft className="h-4 w-4" />}>Back to practice</Button></div></div>;
  }

  const targetBand = user?.targetBand ?? null;
  const timerTone = remaining < 60 ? 'text-danger' : remaining < 300 ? 'text-info' : 'text-ink';
  const totalItems = questions.length + (kind === 'WRITING' ? 1 : 0);
  const answeredCount = questions.filter((question, index) => Boolean(answers[questionId(question, index)])).length + (kind === 'WRITING' && writingWords > 0 ? 1 : 0);

  return (
    <div className="fixed inset-0 z-50 flex min-h-screen flex-col overflow-y-auto bg-bone">
      <header className="sticky top-0 z-20 border-b border-rule bg-bone/95 px-4 py-3 backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <Button variant="ghost" className="min-h-11" onClick={() => setShowExitConfirm(true)} leading={<ArrowLeft className="h-4 w-4" />}>Exit</Button>
          <div className="min-w-0 flex-1 text-center">
            <p className="truncate text-[13px] font-semibold text-ink">{test.title}</p>
            <p className="text-[11px] text-muted">{test.difficulty} · {test.timeLimitMinutes} min</p>
          </div>
          <div className={`min-w-[68px] text-right font-semibold tabular-nums ${timerTone}`} aria-live="off" aria-label={`Time remaining ${formatClock(remaining)}`}>
            {formatClock(remaining)}
          </div>
        </div>
      </header>

      {result ? (
        <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-7 sm:px-8">
          <section className="rounded-card border border-rule bg-paper p-5 sm:p-8">
            <div className="flex flex-col items-center text-center">
              <ScoreStamp band={result.band} />
              <h1 className="mt-5 font-display text-[30px] leading-tight text-ink">Test complete</h1>
              <p className="mt-1 text-sm text-muted">{test.title}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Badge tone="marigold">Band {formatBand(result.band)}</Badge>
                <Badge>{kind === 'SPEAKING' && !questions.some((question) => question.answer != null) ? `Self-assessed · ${formatBand(result.band)}` : kind === 'WRITING' && !questions.some((question) => question.answer != null) ? `${result.score} words` : `${result.score} / ${questions.filter((question) => question.answer != null).length} correct`}</Badge>
              </div>
              {kind === 'WRITING' && !questions.some((question) => question.answer != null) ? <p className="mt-3 max-w-lg text-[12px] text-muted">This approximate band reflects response length only. It does not assess grammar, vocabulary or task response.</p> : null}
              <p className="mt-2 text-[12px] text-muted">Time used {formatClock(result.timeTakenSeconds)}</p>
            </div>
            <div className="mt-7 rounded-card border border-rule bg-bone px-4 py-3">
              <BandScale current={result.band} target={targetBand} />
            </div>
          </section>

          {questions.length ? (
            <section className="mt-7">
              <h2 className="mb-3 font-display text-[24px] text-ink">Answer review</h2>
              <div className="space-y-3">
                {questions.map((question, index) => {
                  const key = questionId(question, index);
                  const given = answers[key] || '';
                  const known = question.answer != null;
                  const correct = known && isCorrect(question, given);
                  return (
                    <Card key={key} className="p-4 sm:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Question {index + 1}</p>
                          <p className="mt-1 text-sm font-medium leading-6 text-ink">{question.prompt || question.question || 'Question'}</p>
                        </div>
                        {known ? <Badge tone={correct ? 'forest' : 'danger'}>{correct ? 'Correct' : 'Review'}</Badge> : <Badge>Self-assessed</Badge>}
                      </div>
                      <p className="mt-3 text-[13px] text-muted">Your answer: <span className="font-semibold text-ink">{given || 'Not answered'}</span></p>
                      {known ? <p className="mt-1 text-[13px] text-muted">Answer: <span className="font-semibold text-ink">{expectedAnswer(question)}</span></p> : null}
                    </Card>
                  );
                })}
              </div>
            </section>
          ) : null}

          {kind === 'LISTENING' && payload.transcript ? (
            <section className="mt-7">
              <h2 className="mb-3 font-display text-[24px] text-ink">Transcript</h2>
              <Card className="p-4 sm:p-5">
                <p className="whitespace-pre-wrap text-[14px] leading-7 text-ink">{payload.transcript}</p>
              </Card>
              <p className="mt-2 text-[12px] text-muted">The transcript is shown after submission so you can check your answers against the recording.</p>
            </section>
          ) : null}

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={exit}>Back to practice</Button>
            <Button onClick={retry}>Try again</Button>
          </div>
        </main>
      ) : (
        <>
          <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-5 pb-28 sm:px-8 sm:py-8">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div><Badge>{kind.toLowerCase()}</Badge><p className="mt-2 text-[12px] text-muted">{test.subtitle}</p></div>
              <p className="shrink-0 text-[12px] tabular text-muted">{totalItems ? `${answeredCount} / ${totalItems} answered` : kind === 'SPEAKING' ? 'Self-assessed practice' : 'Writing practice'}</p>
            </div>
            {kind === 'READING' ? (
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <Paper className="lg:sticky lg:top-20 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
                  <h1 className="mb-4 font-display text-[26px] leading-tight text-ink">Passage</h1>
                  <p className="max-w-[68ch] whitespace-pre-wrap font-display text-[18px] leading-[1.65] text-ink">{payload.passage || 'Read the passage and answer the questions below.'}</p>
                </Paper>
                <QuestionList questions={questions} answers={answers} onChange={changeAnswer} />
              </div>
            ) : kind === 'LISTENING' ? (
              <div className="space-y-5">
                <Paper>
                  <h1 className="font-display text-[26px] leading-tight text-ink">Listen to the recording</h1>
                  {test.audioUrl ? <audio className="mt-4 w-full" controls preload="metadata" src={test.audioUrl}>Your browser does not support audio playback.</audio> : <p className="mt-3 text-sm text-muted">No audio is available for this test.</p>}
                </Paper>
                <QuestionList questions={questions} answers={answers} onChange={changeAnswer} />
              </div>
            ) : kind === 'WRITING' ? (
              <div className="grid gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                <Paper>
                  <Badge>{String(payload.taskType || 'Writing task')}</Badge>
                  <h1 className="mt-4 font-display text-[26px] leading-tight text-ink">Task prompt</h1>
                  <p className="mt-3 whitespace-pre-wrap font-display text-[18px] leading-[1.6] text-ink">{payload.prompt || test.subtitle}</p>
                  {payload.chart === 'bar' && payload.chartData ? <BarChart data={payload.chartData} /> : null}
                </Paper>
                <section>
                  <label htmlFor="writing-response" className="mb-2 block text-sm font-semibold text-ink">Your response</label>
                  <Textarea id="writing-response" value={writingText} onChange={(event) => setWritingText(event.target.value)} placeholder="Write your response here…" className="min-h-[320px] bg-paper text-[15px] leading-7" />
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px]" aria-live="polite">
                    <span className="font-semibold tabular text-ink">{writingWords} words</span>
                    <Badge tone={writingWords >= minimumWords ? 'forest' : 'info'}>{minimumWords} words minimum</Badge>
                  </div>
                </section>
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-5">
                <Paper>
                  <Badge>Speaking · Part {String(payload.part || 2)}</Badge>
                  <h1 className="mt-4 font-display text-[26px] leading-tight text-ink">{String(payload.cueCard || 'Speaking prompts')}</h1>
                  {Array.isArray(payload.bullets) ? <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-6 text-ink">{payload.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul> : null}
                  {Array.isArray(payload.prompts) ? <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-6 text-ink">{payload.prompts.map((prompt) => <li key={prompt}>{prompt}</li>)}</ol> : null}
                </Paper>
                <Card>
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <label htmlFor="speaking-band" className="mb-1.5 block text-[13px] font-semibold text-ink">Self-assessed band</label>
                      <select id="speaking-band" className="h-11 w-full rounded-field border border-rule bg-paper px-3 text-sm text-ink focus:border-indigo focus:outline-none focus:ring-2 focus:ring-indigo/15 sm:max-w-40" value={selfBand} onChange={(event) => setSelfBand(event.target.value)}>
                        {BAND_OPTIONS.map((band) => <option key={band} value={band}>{band}</option>)}
                      </select>
                    </div>
                    <VoiceRecorder maxSeconds={Number(payload.speakSeconds) || 120} />
                  </div>
                </Card>
              </div>
            )}
            {submitError ? <div className="mx-auto mt-5 max-w-3xl"><ErrorState message={submitError} onRetry={() => { void submit(autoSubmitRef.current); }} /></div> : null}
          </main>
          <div className="sticky bottom-0 z-10 border-t border-rule bg-paper/95 px-5 py-3 backdrop-blur sm:px-8">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
              <p className="hidden text-[12px] text-muted sm:block">{remaining === 0 ? 'Time is up. Submit your answers to finish.' : 'Your answers stay on this device until you submit.'}</p>
              <Button className="ml-auto min-w-36" loading={submitting} onClick={() => { void submit(false); }}>{submitting ? 'Submitting…' : remaining === 0 ? 'Submit now' : 'Submit test'}</Button>
            </div>
          </div>
        </>
      )}

      <Modal open={showExitConfirm} onClose={() => setShowExitConfirm(false)} title="Leave this test?" description="Your answers will not be saved unless you submit the test." footer={<><Button variant="secondary" onClick={() => setShowExitConfirm(false)}>Stay here</Button><Button variant="danger" onClick={exit}>Exit test</Button></>}>
        <p className="text-sm text-muted">You have answered {answeredCount} item{answeredCount === 1 ? '' : 's'} so far.</p>
      </Modal>
    </div>
  );
}

function BarChart({ data }: { data: ChartData }) {
  const titleId = useId();
  const descId = useId();
  const categories = (data.categories || []).map(String);
  const series = (data.series || []).slice(0, 4).map((entry, index) => ({
    label: String(entry.label ?? `Series ${index + 1}`),
    values: categories.map((_, categoryIndex) => Number(entry.values?.[categoryIndex]) || 0),
  }));
  if (!categories.length || !series.length) return null;
  const unit = data.unit ? String(data.unit) : '';
  const max = Math.max(1, ...series.flatMap((entry) => entry.values));
  const colors = ['var(--color-indigo)', 'var(--color-marigold)', 'var(--color-forest)', 'var(--color-info)'];
  const width = 300;
  const labelWidth = 70;
  const plotWidth = 178;
  const rowHeight = 36;
  const barHeight = 11;
  const height = categories.length * rowHeight + 4;
  const description = `Grouped bar chart. ${categories
    .map((category, categoryIndex) => `${category}: ${series.map((entry) => `${entry.label} ${entry.values[categoryIndex]}${unit ? ` ${unit}` : ''}`).join(', ')}.`)
    .join(' ')}`;
  return (
    <figure className="mt-5 border-t border-rule pt-4">
      <figcaption className="text-[12px] font-semibold text-ink">{data.title || 'Chart'}</figcaption>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5" aria-hidden="true">
        {series.map((entry, index) => (
          <span key={entry.label} className="inline-flex items-center gap-1.5 text-[11px] text-muted">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: colors[index % colors.length] }} />
            {entry.label}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="mt-2 h-auto w-full" role="img" aria-labelledby={`${titleId} ${descId}`}>
        <title id={titleId}>{data.title || 'Grouped bar chart'}</title>
        <desc id={descId}>{description}</desc>
        {categories.map((category, categoryIndex) => {
          const top = 4 + categoryIndex * rowHeight;
          return (
            <g key={category}>
              <text x={0} y={top + barHeight + 2} fontSize="10.5" fill="var(--color-ink)">{category}</text>
              {series.map((entry, seriesIndex) => {
                const value = entry.values[categoryIndex];
                const barWidth = Math.max(2, (value / max) * plotWidth);
                const y = top + seriesIndex * (barHeight + 3);
                return (
                  <g key={entry.label}>
                    <rect x={labelWidth} y={y} width={barWidth} height={barHeight} rx={2} fill={colors[seriesIndex % colors.length]} />
                    <text x={labelWidth + barWidth + 4} y={y + barHeight - 2} fontSize="9.5" fill="var(--color-muted)">{value}{unit ? ` ${unit}` : ''}</text>
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
      <p className="mt-2 text-[11px] leading-5 text-muted">{data.caption || `${data.title || 'Chart'}${unit ? ` (${unit})` : ''}`}</p>
    </figure>
  );
}

function QuestionList({ questions, answers, onChange }: { questions: Question[]; answers: Record<string, string>; onChange: (key: string, value: string) => void }) {
  if (!questions.length) return <Card><p className="text-sm text-muted">This test has no structured questions. Review the prompt and submit when you are ready.</p></Card>;
  return <div className="space-y-3">{questions.map((question, index) => {
    const key = questionId(question, index);
    const type = String(question.type || '').toLowerCase();
    const options = type === 'tfng' ? ['TRUE', 'FALSE', 'NOT GIVEN'] : (Array.isArray(question.options) ? question.options.map(String) : []);
    const isChoice = ['mcq', 'multiple-choice', 'multiple_choice', 'tfng'].includes(type);
    return (
      <Card key={key} className="p-4 sm:p-5">
        <p className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-muted">Question {index + 1}</p>
        <h2 className="mb-4 text-[15px] font-semibold leading-6 text-ink">{question.prompt || question.question || 'Question'}</h2>
        {isChoice ? (
          <div className="space-y-2">
            {options.map((option, optionIndex) => {
              const value = type === 'tfng' ? option : String.fromCharCode(65 + optionIndex);
              const label = type === 'tfng' ? option : `${value}. ${option}`;
              return <label key={`${key}-${value}`} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-rule bg-paper px-3 py-2 text-sm text-ink has-[:checked]:border-indigo has-[:checked]:bg-indigo-soft/40">
                <input type="radio" name={key} value={value} checked={answers[key] === value} onChange={(event) => onChange(key, event.target.value)} className="h-4 w-4 accent-indigo" />
                <span>{label}</span>
              </label>;
            })}
          </div>
        ) : (
          <Input aria-label={`Answer for question ${index + 1}`} value={answers[key] || ''} onChange={(event) => onChange(key, event.target.value)} placeholder="Type your answer" />
        )}
      </Card>
    );
  })}</div>;
}

function VoiceRecorder({ maxSeconds }: { maxSeconds: number }) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [audioUrl, setAudioUrl] = useState('');
  const [error, setError] = useState('');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const intervalRef = useRef<number | null>(null);
  const elapsedRef = useRef(0);
  const audioUrlRef = useRef('');

  const stop = useCallback(() => {
    if (intervalRef.current != null) window.clearInterval(intervalRef.current);
    intervalRef.current = null;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setRecording(false);
  }, []);

  const start = async () => {
    setError('');
    if (!window.isSecureContext) {
      setError('Voice recording needs a secure connection (HTTPS or localhost). You can still complete the speaking test.');
      return;
    }
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Voice recording is not supported in this browser. You can still complete the speaking test.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onstop = () => {
        if (!chunksRef.current.length) return;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
        const nextUrl = URL.createObjectURL(blob);
        audioUrlRef.current = nextUrl;
        setAudioUrl(nextUrl);
      };
      recorder.start();
      elapsedRef.current = 0;
      setElapsed(0);
      setRecording(true);
      intervalRef.current = window.setInterval(() => {
        elapsedRef.current += 1;
        setElapsed(Math.min(elapsedRef.current, maxSeconds));
        if (elapsedRef.current >= maxSeconds) stop();
      }, 1000);
    } catch {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setError('Microphone access was not available. Check your browser permission or continue without recording.');
    }
  };

  useEffect(() => () => {
    if (intervalRef.current != null) window.clearInterval(intervalRef.current);
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null;
      recorder.stop();
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
  }, []);

  return (
    <div className="min-w-0 sm:w-64">
      {recording ? (
        <Button type="button" variant="danger" full onClick={stop} leading={<Square className="h-4 w-4" />}>Stop · {formatClock(elapsed)}</Button>
      ) : (
        <Button type="button" variant="secondary" full onClick={() => { void start(); }} leading={<Mic className="h-4 w-4" />}>{audioUrl ? 'Record again' : 'Record answer'}</Button>
      )}
      <p className="mt-1.5 text-center text-[11px] text-muted">Recording timer {formatClock(elapsed)} / {formatClock(maxSeconds)}</p>
      {error ? <p className="mt-2 text-[12px] text-danger" role="status">{error}</p> : null}
      {audioUrl ? <audio className="mt-3 w-full" controls src={audioUrl}>Playback is not supported in this browser.</audio> : null}
    </div>
  );
}
