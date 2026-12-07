# 07 — Screen Contracts

Route screens live in `src/screens/`, feature parts in `src/features/`. Every screen is built at 360px first. Tokens and primitives come from `02-design-system.md`; endpoints from `05-api-graphql.md`. No new API, no new table.

## 1. Route table

| Route | Screen file | Auth | Bottom nav |
|---|---|---|---|
| `/` | `HomeScreen.tsx` | no | yes |
| `/community` | `CommunityScreen.tsx` | no | yes |
| `/community/:id` | `PostScreen.tsx` | no | yes |
| `/practice` | `PracticeScreen.tsx` | no | yes |
| `/practice/test/:id` | `TestPlayerScreen.tsx` | yes | **hidden** |
| `/learn` | `LearnScreen.tsx` | no | yes |
| `/learn/:id` | `LessonScreen.tsx` | no | yes |
| `/centers` | `CentersScreen.tsx` | no | yes |
| `/centers/:id` | `CenterScreen.tsx` | no | yes |
| `/progress` | `ProgressScreen.tsx` | yes | yes |
| `/profile` | `ProfileScreen.tsx` | yes | yes |
| `/coach` | `CoachScreen.tsx` | yes | yes |
| `/auth/login`, `/auth/register`, `/auth/verify` | `AuthLoginScreen.tsx`, `AuthRegisterScreen.tsx`, `AuthVerifyScreen.tsx` | no | **hidden** |

Protected route without a session redirects to `/auth/login?next=<path>` and returns there after login. Bottom nav is 5 items — Home, Community, Practice, Learn, Profile — 64px plus safe-area. Full-height routes hide it, keep 20px padding, and add no 96px bottom padding.

## 2. Navigation map

```
/auth/* ──success──▶ next ?? /
/ ──▶ /community ──▶ /community/:id
  ├──▶ /practice ──▶ /practice/test/:id ──submit──▶ result ──▶ /progress
  ├──▶ /learn ──▶ /learn/:id
  ├──▶ /centers ──▶ /centers/:id ──▶ booking sheet
  ├──▶ /progress ──▶ report PDF · ERD · predictor
  ├──▶ /coach (also Home coach card, Progress)
  └──▶ /profile ──▶ vault · session · app rating · logout ──▶ /auth/login
```

Back uses history. `/practice/test/:id` and `/auth/*` have no back-to-feed path except an explicit exit with confirmation.

## 3. Global rules

- Sticky top bar 56px: `h1` left, one context action right; content scrolls underneath.
- Page padding 20px, section gap 28px, card gap 12px, card padding 20px; max width 1120px; desktop rail 248px; right rail 300px on `/` and `/community`.
- Every data surface has default, loading skeleton, empty (explanation + action), error (plain language + retry), offline. Never spinner-only.
- Route enter 12px rise + fade 200–280ms `power2.out`; exit 8px fall + fade; stagger 40–60ms to max 8; press 0.98 at 120ms; `prefers-reduced-motion` keeps opacity only.

## 4. Screens

### `/`
- **360px:** top-bar greeting → exam countdown strip → band hero card → today action → 2×2 skill grid → community strip (horizontal) → nearest center card. **Elements:** display name, days to exam, overall band, target delta, four skill tiles with band and arrow, three latest posts, one center with distance.
- **Data:** `GET /api/stats`, `GET /api/auth/session`, `GET /api/posts?page=1&pageSize=3`, `GET /api/centers?page=1&pageSize=1&lat=&lng=`; socket room `feed`.
- **Primitives:** PageHeader, Card, Paper, BandScale, ProgressBar, Badge, Pill, Avatar, Skeleton, EmptyState, ErrorState, Button.
- **States:** skeleton band + tiles · empty "No attempts yet. Start with a 20-minute reading set." · error retry · offline cached stats with banner.
- **GSAP:** band count-up 600ms, needle 600ms once, tiles stagger 40ms, community strip fades in after tiles.

### `/community`
- **360px:** composer trigger card → filter row (skill segmented, category select, search) → stacked feed cards → pagination. **Elements:** "Share an update" card opening a Sheet with title, body, category, skill, visibility, optional cover; cards with 16:9 cover, title, two-line excerpt, reaction bar, comment count, stars.
- **Data:** `GET /api/posts?page=&pageSize=6&category=&skill=&q=`, `POST /api/posts`, `POST /api/uploads` for the cover; socket `feed` → `post:created`.
- **Primitives:** PageHeader, Card, Segmented, Select, Field, Textarea, Button, Sheet, ReactionBar, StarRating, Pagination, Skeleton, EmptyState, ErrorState.
- **States:** 3 skeletons · empty "No posts in this filter. Clear it, or write the first one." · error retry · offline banner with the last page.
- **GSAP:** cards stagger 40ms to max 8; optimistic reaction press 0.98; new post slides in at the top.

### `/community/:id`
- **360px:** cover → title, author, time → body (Newsreader) → reaction bar + rating → comment thread → sticky composer above nav. **Elements:** author avatar and username, skill and category pills, body, like/dislike counts, 1–5 stars, threaded comments with one reply level, composer.
- **Data:** `GET /api/posts/:id`, `GET /api/posts/:id/comments?page=&pageSize=20`, `POST /api/posts/:id/comments`, `POST /api/reactions`, `GET/POST /api/ratings/post/:id`; socket `post:join` / `post:leave`, events `comment:created`, `reaction:updated`, `rating:updated`.
- **Primitives:** PageHeader, Paper, Card, Avatar, Pill, Badge, ReactionBar, StarRating, CommentThread, Textarea, Button, Skeleton, ErrorState.
- **States:** skeleton post + 2 comments · empty "No comments yet. Ask the first question." · error retry · offline read-only composer, disabled with reason.
- **GSAP:** body fade 200ms; new comment rises 12px; counts update with 600ms count-up; `aria-live` on the thread.

### `/practice`
- **360px:** skill segmented (Reading, Listening, Writing, Speaking) → difficulty select → test cards → pagination. **Elements:** cards with kind, title, duration, difficulty pill, question count, last band if attempted, "Start".
- **Data:** `GET /api/practice?kind=&page=&pageSize=&difficulty=`, `GET /api/practice/attempts/me` for last bands.
- **Primitives:** PageHeader, Segmented, Select, Card, Badge, Pill, ProgressBar, Pagination, Skeleton, EmptyState, ErrorState, Button.
- **States:** 4 skeletons · empty "No tests for this skill yet. Try another skill." · error retry · offline hides Start with "Needs a connection".
- **GSAP:** tab switch re-staggers cards 40ms; filter change cross-fades 200ms.

### `/practice/test/:id`
- **360px:** full-screen, no nav. Timer top bar → paper question surface → sticky action bar. **Elements:** test title, MM:SS timer, question counter, passage or prompt in Newsreader 18/30, options or text area, Previous / Next / Submit, exit confirmation on back.
- **Data:** `GET /api/practice/:id`, `POST /api/practice/:id/attempts` `{answers, score, band, timeTakenSeconds}`.
- **Primitives:** PageHeader, Paper, Radio, Checkbox, Textarea, Button, ProgressBar, Modal, ScoreStamp, BandScale, Toast.
- **States:** loading skeleton · error "This test is unavailable." with back · submitting (button keeps width) · offline blocks submission and keeps answers in memory.
- **GSAP:** results stamp 400ms overshoot; band needle 600ms; no page transition on submit, to keep focus.

### `/learn`
- **360px:** skill chips → lesson list with 16:9 thumbnails → pagination. **Elements:** thumbnail, title, topic, duration, resume bar when progress exists, "Continue" label.
- **Data:** `GET /api/lessons?page=&pageSize=&skill=`.
- **Primitives:** PageHeader, Pill, Card, ProgressBar, Badge, Pagination, Skeleton, EmptyState, ErrorState.
- **States:** 3 skeletons · empty "No lessons for this skill yet." · error retry · offline cached list with player disabled.
- **GSAP:** thumbnail scale 0.98 on press; cards stagger 40ms.

### `/learn/:id`
- **360px:** 16:9 YouTube iframe → title and meta → progress bar → notes → reaction bar. **Elements:** player, skill and topic pills, duration, saved position, "Mark complete", like/dislike.
- **Data:** `GET /api/lessons/:id`, `POST /api/lessons/:id/progress` `{positionSeconds, completed}` every 15s and on pause, `POST /api/reactions` (`targetType: lesson`).
- **Primitives:** PageHeader, Card, Pill, ProgressBar, ReactionBar, Button, Toast, Skeleton, ErrorState.
- **States:** skeleton player · error "This lesson could not load." · offline poster with saved position, no autoplay.
- **GSAP:** progress bar fills 280ms on resume; never animate the iframe itself.

### `/centers`
- **360px:** keyless map iframe (200px) → geolocation control → distance-sorted list → pagination. **Elements:** map with pins, "Use my location", center cards (name, city, address, distance pill, stars, price, seats left).
- **Data:** `GET /api/centers?page=&pageSize=&lat=&lng=`; `navigator.geolocation` with a manual city fallback.
- **Primitives:** PageHeader, Card, Badge, Pill, StarRating, Button, Pagination, Skeleton, EmptyState, ErrorState, Toast.
- **States:** skeleton list while locating · permission denied "Location is off. Showing all centers." · empty none in city · error retry.
- **GSAP:** list reorders with 40ms stagger after location resolves; distance count-up 600ms.

### `/centers/:id`
- **360px:** hero name and city → address and map link → rating summary and reviews → booking card → booking Sheet. **Elements:** seats left, price BDT, 1–5 stars with count, reviews, DatePicker, time slot select, test type select, notes, Confirm.
- **Data:** `GET /api/centers/:id`, `GET /api/ratings/center/:id`, `POST /api/ratings`, `POST /api/centers/:id/bookings` `{date, timeSlot, testType, notes}`; socket `booking:created` updates seats.
- **Primitives:** PageHeader, Paper, Card, StarRating, DatePicker, Select, Textarea, Button, Sheet, Badge, Toast, Skeleton, ErrorState.
- **States:** skeleton · empty "No reviews yet. Be the first." · sold out "No seats left for this date." · error retry · 409 reopens the sheet with the new seat count.
- **GSAP:** sheet slides from bottom 280ms; success stamp 400ms; seat count counts down 600ms.

### `/progress`
- **360px:** stat strip → band trend chart → predictor card → report card → ERD tab. **Elements:** overall band, attempts count, target delta, per-skill bars, five predictor sliders, download report, ERD viewer.
- **Data:** `GET /api/practice/attempts/me`, `GET /api/users/me`, `GET /api/reports/progress.pdf`, `/docs/ERD.svg`; prediction is local (`06-features/uploads-reports-ml-ai.md`).
- **Primitives:** PageHeader, Card, Paper, BandScale, ProgressBar, Tabs, Select, Button, Badge, Skeleton, EmptyState, ErrorState.
- **States:** skeleton stats and chart · empty "Sit one test to start your trend." linking `/practice` · model error uses the heuristic label · report error toast with retry.
- **GSAP:** bars grow 280ms on mount, band count-up 600ms, needle 600ms on slider change, tab underline 200ms.

### `/profile`
- **360px:** identity card → verification rows → username field → vault grid → session panel → app rating → logout. **Elements:** avatar with upload, display name, bio, city, target band, email and phone status as icon plus word, live username check, 3-up upload grid, expiry and `jti`, 1–5 app stars, logout.
- **Data:** `GET /api/users/me`, `GET /api/auth/session`, `POST /api/uploads`, `PATCH /api/users/me`, `GET /api/uploads/me?page=`, `GET /api/users/username-available?username=`, `POST /api/ratings` (`targetType: app`, `targetId: ielts-prep-bd`), `POST /api/auth/logout`.
- **Primitives:** PageHeader, Card, Avatar, Field, Badge, Pill, StarRating, Pagination, Button, Divider, Toast, Skeleton, EmptyState, ErrorState.
- **States:** skeleton rows · empty vault "Upload a photo to start your vault." · username taken inline `--danger` · expired session redirects to login · per-section error retry.
- **GSAP:** sections stagger 40ms; avatar swap cross-fades 200ms; success toast stamps 400ms.

### `/coach`
- **360px:** provider chip → message thread → suggestion chips when empty → sticky composer above nav. **Elements:** user and coach bubbles, provider label, three suggested prompts, textarea with send, offline banner, disclaimer line.
- **Data:** `POST /api/ai/coach` `{message, history?}` → `{reply, provider}`; client fallback in `offlineCoach.ts`.
- **Primitives:** PageHeader, Card, Pill, Badge, Textarea, Button, Skeleton, EmptyState, ErrorState, Toast.
- **States:** empty with prompts · sending (send disabled, three dots) · `429` countdown from `Retry-After` · offline "Offline coach" · error retry keeps the draft.
- **GSAP:** message rise 12px at 200ms; typing dots are functional only and stop under reduced motion.

### `/auth/*`
- **360px:** full-screen, no nav. Centered card, wordmark, one heading, one primary action, 20px padding; step indicator on verify. **Elements:** login (identifier, password, demo hint, link to register) · register (username with live check, display name, email, phone, password) · verify (6-digit code inputs, resend timer, dev code panel and preview link outside production).
- **Data:** `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/verify/request`, `POST /api/auth/verify/confirm`, `GET /api/auth/session`, `GET /api/users/username-available?username=`.
- **Primitives:** Card, Field, Button, Checkbox, Divider, Toast, ErrorState, Pill, Badge.
- **States:** idle · submitting (button keeps width) · field errors inline `--danger` · `429` with `Retry-After` · offline "Verification needs a connection." · expired code "That code expired. Send a new one."
- **GSAP:** step change 12px rise 200ms; success stamp 400ms then redirect; no animation before redirect on login.
