# Feature Spec — Practice Hub, Players, External Media

**Status:** ready to implement · **Contract:** `05-api-graphql.md` §5, §8 · **Data:** `practice_tests`, `attempts`, `lessons`
**Rubric:** 8 (pagination), 9 (external audio/video), 14 (attempt date display — the exam-date picker lives in onboarding), 15 (GSAP)

## 1. Intent

One calm place to sit a timed test and one place to watch a strategy lesson. The practice hub is a
library, not a dashboard: segmented skill tabs, a quiet filter row, test cards, pagination. The
player is a full-screen exam desk: timer in the top bar, paper reading surface, sticky actions.

## 2. Rubric mapping

| Rubric | Requirement | Where it is satisfied |
|---|---|---|
| 8 | Pagination `page`/`pageSize`/`total` | `/practice` and `/learn` lists, `Pagination` primitive, page kept in the URL |
| 9 | External audio/video | `/learn/:id` YouTube iframe from `lessons.youtube_id`; `/practice/test/:id` HTML5 audio from `practice_tests.audio_url` |
| 14 | Datepicker (display half) | Attempt date on each result and in `GET /practice/attempts/me` history, formatted `D MMM YYYY` |
| 15 | GSAP | Card stagger 40–60ms (max 8), band count-up 600ms, needle 600ms, result stamp 400ms |

## 3. Routes

| Route | Screen | Purpose |
|---|---|---|
| `/practice` | `PracticeHubScreen` | Skill tabs, filters, paginated catalog |
| `/practice/test/:id` | `PracticePlayerScreen` | Full-screen player, timer, submit |
| `/practice/results/:attemptId` | `PracticeResultScreen` | BandScale + ScoreStamp summary |
| `/learn` | `LessonListScreen` | Paginated YouTube lessons |
| `/learn/:id` | `LessonPlayerScreen` | YouTube iframe, progress save |

Results is presentation-only: it reads the `POST …/attempts` response held in router state and falls
back to `GET /practice/attempts/me` on a hard reload. There is no attempt-detail endpoint; do not
invent one.

## 4. Component map

| File | Responsibility |
|---|---|
| `src/features/practice/PracticeHub.tsx` | `Segmented` skill tabs, filter row (`Select` difficulty), grid of `PracticeCard` |
| `src/features/practice/PracticeCard.tsx` | Title, skill `Badge`, duration, attempt count, chevron |
| `src/features/practice/PlayerShell.tsx` | Top bar with `Timer`, `ProgressBar`, sticky submit bar; hides bottom nav |
| `src/features/practice/ReadingPlayer.tsx` | Passage on `Paper`, question group, `Radio` answers |
| `src/features/practice/ListeningPlayer.tsx` | `AudioPlayer` + question group |
| `src/features/practice/WritingPlayer.tsx` | Task prompt, `Textarea`, `WordCount` |
| `src/features/practice/SpeakingPlayer.tsx` | Prompt cards, prep/speak timers, self-band `Select` |
| `src/features/practice/AudioPlayer.tsx` | Native `<audio>` wrapped in a 44px `IconButton` row, tabular time |
| `src/features/practice/ResultSummary.tsx` | `BandScale`, `ScoreStamp`, per-question list |
| `src/features/learn/LessonPlayer.tsx` | Lazy YouTube iframe, resume via `POST …/progress` |

## 5. API calls (exact)

| Call | When | Payload / notes |
|---|---|---|
| `GET /api/practice?kind=&page=&pageSize=&difficulty=` | Hub load, tab change, page change | `kind` ∈ `reading\|listening\|writing\|speaking`; returns paginated items with `total`, `page`, `pageSize`, `totalPages` (same page shape as `PostPage`) |
| `GET /api/practice/:id` | Player mount | Full `payload`, `audio_url`, `kind`, `difficulty` |
| `POST /api/practice/:id/attempts` | Submit | `{answers, score, band, timeTakenSeconds}`; `band` 0–9 |
| `GET /api/practice/attempts/me` | Result fallback, history strip | Attempts with `band`, `score`, `createdAt` |
| `GET /api/lessons?page=&pageSize=&skill=` | `/learn` | Includes the current user's progress |
| `GET /api/lessons/:id` | Lesson mount | `youtube_id`, `skill`, `topic` |
| `POST /api/lessons/:id/progress` | Every 15s while playing, and on unmount | `{positionSeconds, completed}` |

Submit example:

```json
{ "answers": { "q1": "B", "q2": "TRUE" }, "score": 31, "band": 7.0, "timeTakenSeconds": 3480 }
```

For `practice_tests` the player reads `payload` for prompt, passage, sections, questions, and the
audio URL from `audio_url`. `attempts` stores `score`, `band`, `answers` — nothing else is added.

## 6. Behaviour per skill

- **Reading** — passage in Newsreader 18/30, max 68ch, on `Paper`; questions in a second scroll
  region on mobile (stacked, not split). Answers keyed `q<index>`.
- **Listening** — `audio_url` is played through `AudioPlayer`; one play by default, secondary
  `Replay` action allowed in practice mode. Answer grid mirrors reading.
- **Writing** — `Textarea` with live `WordCount` (`aria-live="polite"`), target shown as
  "150 words minimum" or "250 words minimum"; under-target submit asks for confirmation.
- **Speaking** — read-only prompt cards, one-minute prep countdown, then speak countdown; band is
  self-assessed from a `Select` (0–9 in 0.5 steps) and sent in the attempt body.
- **Timer** — countdown with `tabular-nums`; length is a client constant per kind (reading 3600s,
  listening 1800s, writing 3600s, speaking 900s) unless `payload.durationSeconds` is present.
  Neutral until 5 minutes remain, `--info` under 5 minutes, `--danger` under 60 seconds, auto-submit
  at zero with the answers already in state.
- **YouTube** — `https://www.youtube-nocookie.com/embed/<youtube_id>?rel=0`, `loading="lazy"`,
  `title` set to the lesson title, 16:9 box on `Paper`. Never autoplay.

## 7. States

Every list and player needs default, loading (`Skeleton` cards, never a spinner-only screen), empty
(`EmptyState`: "No writing tests yet. Try reading."), error (`ErrorState` with the server `message`
and a retry), and offline (cached shell, inline banner). Player extra states: unanswered questions
on submit, timer expired, submit in flight (`Button` loading, width kept), submit failed (retry keeps
answers). Locked test behind auth redirects to login with `?next=`.

## 8. Design and motion

Mobile-first 360px: page padding 20px, card gap 12px, card padding 20px, radius 20, 1px `--rule`
hairline before any shadow. Bottom nav is hidden on `/practice/test/:id`; content bottom padding
96px elsewhere. Tokens only — `--bone` canvas, `--paper` surfaces, `--ink` text, `--indigo` primary
action, `--muted` metadata, `--marigold` and `--marigold-soft` for the band and target only, ink text
on marigold. No raw hex, no ad-hoc radii, no inline font sizes. Cards stagger 40–60ms capped at 8;
band numbers count up 600ms; the `BandScale` needle travels 600ms; the `ScoreStamp` lands in 400ms
with slight overshoot. Under `prefers-reduced-motion` keep opacity only.

## 9. Acceptance checklist

- [ ] `/practice` loads page 1, `Pagination` moves to page 2, and reloading the URL keeps the page and skill.
- [ ] Each of the four skill tabs issues `GET /api/practice?kind=<skill>` and shows only that kind.
- [ ] Reading passage renders on paper at 360px with no horizontal scroll and no font below 14px.
- [ ] Listening player plays `audio_url` from the DB; the same test reopens with the same clip.
- [ ] Writing word count updates per keystroke and warns below the minimum.
- [ ] Timer counts down, turns `--info` then `--danger`, and auto-submits at zero.
- [ ] Submit posts `{answers, score, band, timeTakenSeconds}` and lands on the result screen.
- [ ] Result shows `BandScale`, `ScoreStamp`, band 0–9, and the attempt date.
- [ ] `/learn/:id` embeds the YouTube video from `youtube_id`; progress posts every 15s.
- [ ] Both lists paginate server-side and show `EmptyState` when filtered to nothing.

## 10. Demo step

Phone: Practice → Writing tab → open a test → type until the word count passes the target → submit →
read the band and stamp → back → Learn → open a lesson → play the video → open a listening test and
play the audio. One take, no refresh, no devtools.
