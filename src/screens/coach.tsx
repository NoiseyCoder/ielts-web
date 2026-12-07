import { useEffect, useRef, useState } from 'react';
import { Badge, Button, Card, Field, Pill, Textarea } from '../components/design';
import { PageHeader, Screen } from '../components/app/AppShell';
import { ApiError, api } from '../lib/api';
import { prefersReducedMotion } from '../lib/gsap';

type CoachRole = 'user' | 'assistant';
type CoachMessage = { role: CoachRole; content: string };
type Provider = 'gemini' | 'free-llm' | 'offline';

const suggestions = ['Make me a 7-day reading plan', 'Explain Writing Task 2 structure', 'How should I review a mock?'];
const providerLabels: Record<Provider, string> = {
  gemini: 'Gemini',
  'free-llm': 'Community model',
  offline: 'Study coach (built-in)',
};

function offlineReply(message: string) {
  const lower = message.toLowerCase();
  if (lower.includes('plan') || lower.includes('week')) {
    return 'Seven-day plan: 1) Reading passage and error review. 2) Listening section with transcript. 3) Plan and write one Task 2 essay. 4) Record a two-minute Speaking Part 2 answer. 5) Complete a timed Reading test. 6) Write Task 1 and check the overview. 7) Take a mock and review your error log.';
  }
  if (lower.includes('writing')) {
    return 'For Writing Task 2, spend four minutes planning your position, two main ideas and one example for each. Write 250 words in 32 minutes, then use four minutes to check cohesion, articles and plurals.';
  }
  if (lower.includes('mock') || lower.includes('review')) {
    return 'Review a mock in three passes: mark each answer you were unsure about, write why every missed answer was wrong, then choose one pattern to practise next. Keep an error log and revisit it after your next attempt.';
  }
  return 'Choose one IELTS skill for this week. I can help you set a timed task, a specific band goal and a short review step you can finish today.';
}

export function CoachScreen() {
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [provider, setProvider] = useState<Provider>('offline');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const threadEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'end' });
  }, [messages, sending]);

  async function sendMessage(message = draft) {
    const content = message.trim();
    if (!content || sending) return;

    setSending(true);
    setError('');
    setOffline(false);
    try {
      const result = await api.post<{ reply: string; provider: string }>('/api/ai/coach', {
        message: content,
        history: messages.slice(-6),
      });
      const nextProvider: Provider = result.provider === 'gemini' || result.provider === 'free-llm' ? result.provider : 'offline';
      setProvider(nextProvider);
      setMessages((current) => [...current, { role: 'user', content }, { role: 'assistant', content: result.reply }]);
      setDraft('');
    } catch (requestError) {
      if (requestError instanceof ApiError) {
        setError(requestError.status === 429 ? 'The coach is busy. Wait a moment, then try again.' : requestError.message);
      } else {
        setProvider('offline');
        setOffline(true);
        setMessages((current) => [...current, { role: 'user', content }, { role: 'assistant', content: offlineReply(content) }]);
        setDraft('');
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen className="flex min-h-[calc(100dvh-7rem)] flex-col">
      <PageHeader title="AI coach" subtitle="A practical study plan, one focused step at a time." action={<Badge tone={provider === 'gemini' ? 'info' : provider === 'free-llm' ? 'forest' : 'neutral'}>{providerLabels[provider]}</Badge>} />

      {offline ? <p className="mb-4 rounded-xl border border-rule bg-bone px-4 py-3 text-sm text-muted" role="status">You are offline. Replies are coming from the built-in coach.</p> : null}

      <Card className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex-1 space-y-4 pb-4" aria-live="polite" aria-relevant="additions text">
          {!messages.length ? (
            <div className="flex min-h-56 flex-col items-center justify-center py-8 text-center">
              <h2 className="text-[22px] leading-tight text-ink">What would you like to work on?</h2>
              <p className="mt-2 max-w-md text-sm text-muted">Ask about IELTS practice, or start with one of these prompts.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {suggestions.map((suggestion) => (
                  <Pill key={suggestion} onClick={() => void sendMessage(suggestion)} disabled={sending} className="h-auto min-h-11 whitespace-normal py-2.5 text-left">
                    {suggestion}
                  </Pill>
                ))}
              </div>
            </div>
          ) : messages.map((message, index) => (
            <div key={`${index}-${message.role}`} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[88%] whitespace-pre-wrap rounded-card border px-4 py-3 text-sm leading-6 ${message.role === 'user' ? 'border-indigo bg-indigo text-paper' : 'border-rule bg-bone text-ink'}`}>
                <p className="sr-only">{message.role === 'user' ? 'You said:' : 'Coach replied:'}</p>
                {message.content}
              </div>
            </div>
          ))}
          {sending ? (
            <div className="flex justify-start" role="status" aria-label="Coach is typing">
              <div className="rounded-card border border-rule bg-bone px-4 py-3 text-sm text-muted">
                Coach is thinking…
              </div>
            </div>
          ) : null}
          <div ref={threadEndRef} />
        </div>

        {error ? <p className="mb-3 text-sm text-danger" role="alert">{error}</p> : null}
        <form onSubmit={(event) => { event.preventDefault(); void sendMessage(); }} className="sticky bottom-20 z-10 rounded-card border border-rule bg-paper p-3 lg:static">
          <Field label="Your message" htmlFor="coach-message" hint={`${draft.length}/800 characters`}>
            <Textarea
              id="coach-message"
              value={draft}
              maxLength={800}
              rows={3}
              placeholder="Ask about a skill, practice plan or mock review…"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  void sendMessage();
                }
              }}
              disabled={sending}
              className="min-h-20"
            />
          </Field>
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-xs text-muted">IELTS study guidance only. No score guarantees.</p>
            <Button type="submit" loading={sending} disabled={!draft.trim()}>Send</Button>
          </div>
        </form>
      </Card>
    </Screen>
  );
}
