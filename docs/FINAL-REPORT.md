# IELTS Prep BD — Final Project Report

**Course:** Mobile Apps — required-feature project
**Submitted:** 8 December 2026
**Deliverable:** React 19 PWA + Express 5 API, with a signed Android WebView shell
**Repository:** `/run/media/anax/EXTRA/apps/ielts-web`

## Executive summary

IELTS Prep BD is a mobile-first IELTS preparation app for Bangladeshi candidates: a React 19 and TypeScript PWA served by an Express 5 API over `node:sqlite`, with Socket.IO for live updates, TensorFlow.js for on-device band prediction, PDFKit reports, GraphQL Yoga beside REST, and a signed Android APK wrapping the same PWA in a WebView shell. All 23 features in `Mobile Apps.pdf` are implemented in the running code: an independent audit traced every rubric row to a route, API or socket path and demo step, with no doc-only rows. Typecheck, 20 tests and the production build pass. Item 24 is unannounced, so nothing is claimed for it. Three items are working equivalents: a Crystal-style PDFKit report instead of SAP Crystal Reports, cloud adapters defaulting to local disk without credentials, and an AI coach that runs on Gemini, a free tier or offline.

## 1. Requirements coverage

| # | Requirement (short) | How it is implemented | Demo / evidence |
|---|---|---|---|
| 1 | ERD as scalable PDF | Generated from `server/schema.sql` as A3 vector PDF/SVG; 14 tables, 117 columns. | `/progress` ERD tab; open `docs/ERD.pdf` |
| 2 | Real-time commenting | `comments` table; Socket.IO room `post:<id>`; writes broadcast `comment:created`; one reply level. | Comment on the phone; it appears on a second client |
| 3 | Like/dislike live count | One `reactions` row per user and target; transactional counts emit `reaction:updated`. | Like on one client; the other count changes |
| 4 | Live username check | Debounced `GET /api/users/username-available` over a unique index. | Type `nadia`, then a free name |
| 5 | Email and phone verification | Six-digit hashed codes, ten-minute expiry, five attempts; local mail and demo SMS. | Verify both at `/auth/verify` |
| 6 | Multiple inputs and dropdowns | Composer and booking forms use 4+ inputs and 2+ selects. | Create a post; book a slot |
| 7 | Interactive rating | 1–5 stars per post, center and app; aggregates emit `rating:updated`. | Rate a center and the app; averages move |
| 8 | Pagination | Server `page`, `pageSize`, `total` on feed, lessons, practice and centers; URL keeps state. | Feed page 2, then reload |
| 9 | External audio/video | YouTube iframe from `lessons`; HTML5 audio for seeded MP3s. | Play a lesson and a listening clip |
| 10 | Maps and live location | Keyless Maps iframe per center; geolocation distance sort; center pin. | Allow location; nearest sorts first |
| 11 | Session/JWT | Seven-day JWT in an httpOnly, SameSite=Lax cookie; `sessions` rows; expiry endpoint. | Session panel at `/profile`; logout |
| 12 | On-device ML | TensorFlow.js MLP in `public/ml/`; browser inference mapped to band 4–9. | Move predictor sliders |
| 13 | Upload, display, cloud | `uploads` table; local disk default; S3/MinIO and Cloudinary adapters; gallery. | Upload a photo; check provider |
| 14 | Datepicker | `react-day-picker` for exam and booking dates. | Pick both dates |
| 15 | GSAP animations | Route transitions, staggered cards, count-ups and a band needle. | Home → Community; watch the count-up |
| 16 | Tailwind CSS | Tailwind v4 `@theme` tokens for palette, type, radii and spacing. | Inspect a token-driven utility |
| 17 | Workflow tools | Git, Vite build, npm scripts, two Actions workflows. | `git log`, `npm run build`, CI files |
| 18 | GraphQL | GraphQL Yoga at `/graphql` for lessons and stats; GraphiQL off in prod. | POST a query; dev server for the IDE |
| 19 | REST APIs | Express routers under `/api` for every feature; `/api/health`. | Network tab or `curl /api/health` |
| 20 | Crystal Report | PDFKit builds a Crystal-style report from live bands and attempts; SAP Crystal is Windows-only. | `GET /api/reports/progress.pdf` |
| 21 | Modern frontend | React 19, TypeScript, Vite 6, React Router 7; PWA manifest and service worker. | Install on localhost/HTTPS |
| 22 | Container or CI | Multi-stage `Dockerfile`, Compose with MinIO profile, Actions for typecheck, tests and build. | Inspect `web-ci.yml`; npm demo |
| 23 | Generative AI | Gemini with a key, then Pollinations' free endpoint, then an offline coach; the badge names the provider. | Ask for a seven-day plan at `/coach` |
| 24 | TBD | Not shipped; seam is a router plus a screen in `src/App.tsx`. | Awaiting details |

## 2. Feature walkthrough

### 2.1 Auth and verification

Registration covers email/password, the live username check, six-digit email and phone codes (hashed, ten-minute expiry, five attempts), onboarding and a JWT cookie session with visible expiry. Local delivery shows the code, so paid mail or SMS is optional.

### 2.2 Community and realtime

The feed composer takes title, body, category, skill, visibility and cover, with filters and pagination. Posts open into comments, one reply level, likes and star ratings. Writes hit SQLite then emit to the feed and post room, so a second client updates without polling. Non-public posts stay author-only.

### 2.3 Practice and on-device ML

The library filters and paginates. Tests run in a timed player with navigation and review. Reading and listening score from correct answers; listening plays a seeded MP3 and reveals the transcript after submission. Writing counts words against a minimum for a simple band; speaking records where possible and takes a self-assessed band. The TensorFlow.js predictor runs locally.

### 2.4 Learn and media

Lessons paginate, open with an embedded YouTube player and store progress per user. Media URLs come from the database, meeting the external-source wording.

### 2.5 Centers, maps and booking

Centers show a keyless Google Map, request geolocation and sort nearest first in a secure context. A center page shows rating, seats and a day picker. Booking writes a row and updates counts over the socket; cancellation releases it.

### 2.6 Progress, report and ERD

Progress combines per-skill bands, an attempt trend, the app rating and the predictor. The report button builds `/api/reports/progress.pdf` from live rows; the APK uses its native download bridge.

### 2.7 AI coach

The coach posts to `/api/ai/coach`; the server tries Gemini, the free endpoint, then the offline coach. Every reply names the provider that answered.

### 2.8 Uploads and cloud storage

Uploads use multipart with an allowlist of JPEG, PNG, WebP, GIF and PDF; SVG is rejected and files are served with `nosniff`. Storage picks local disk, S3/MinIO or Cloudinary by environment and records the provider.

### 2.9 GraphQL and REST

Screens use Zod-validated REST routers under `/api`, with session middleware and rate limits. GraphQL Yoga at `/graphql` adds a schema-driven layer for lessons and statistics without replacing REST.

### 2.10 Android APK shell

`android-apk/` is a Java WebView shell for `bd.ielts.prep`, built with `aapt`, `javac`, `d8`, `zipalign` and `apksigner` — no Gradle. It adds a file chooser, microphone and location prompts, back navigation and cookie persistence. This ROM lacks DownloadManager, so `window.AndroidDownload.saveReport` saves the PDF through MediaStore. The APK is 41 KB and signed with the debug key.

### 2.11 Google sign-in

`src/lib/firebase.ts` uses `signInWithPopup` in a browser and `signInWithRedirect` inside the Android WebView shell; both yield a Firebase ID token that `googleSignIn()` in `src/lib/session.tsx` (or the `/auth/google/return` page) posts to `/api/auth/google`. The server verifies it with `jose` against Google's JWKS, checking the Firebase issuer, project audience and verified email. It links an existing account or creates one with a derived username, then issues the normal session cookie. No service account or client secret is used. The endpoint allows ten attempts per minute. The WebView shell whitelists Google/Firebase auth hosts and uses a Chrome-like user agent so the Google page renders inside the app; a 45-second timeout recovers the UI if the flow is abandoned.

## 3. Technology choices and why

| Choice | Reason | Rejected alternative |
|---|---|---|
| TypeScript | Catches shape errors across client, server and tests. | Plain JavaScript, with unchecked request shapes |
| React 19 + Vite 6 | Fits the screen split; fast HMR and a small build. | Next.js, whose server rendering this SPA does not need |
| Tailwind v4 | `@theme` tokens define the design system once. | SASS with hand-written CSS, which drifts without tokens |
| Express 5 + Node | One language, a router per feature, direct access to the SQLite file. | A second backend framework or tRPC, adding no required work |
| `node:sqlite` | No database service, one portable demo file, real transactions. | PostgreSQL or MySQL, which need a running service |
| Socket.IO | Server push with rooms, reconnect and a matching client; no polling. | `setInterval` polling, which lags, or raw WebSockets |
| JWT httpOnly cookie | Keeps the token away from injected script; works in the WebView. | Bearer tokens in `localStorage`, readable by XSS |
| TensorFlow.js | On-device inference without a server round trip. | TensorFlow Lite, native-only; server inference, not on-device |
| GSAP | Timeline control for transitions, staggers and count-ups. | CSS-only transitions, which cannot sequence count-ups |
| PDFKit | Builds the grouped report from live rows. | SAP Crystal, Windows-only; print-to-PDF, not data-generated |
| GraphQL Yoga | Small standards-based server mounted beside Express. | Apollo Server, heavier for one schema; REST only misses item 18 |
| React Day Picker | Accessible calendar themeable with tokens. | Native date input, inconsistent in WebViews |
| S3 / Cloudinary | Real cloud paths by environment, provider recorded per file. | Firebase Storage, another SDK and credential model |
| Firebase Auth + `jose`/JWKS | Google sign-in with no client secret or service account. | Server OAuth code flow, which needs a secret |
| Docker + Actions | Reproducible image and per-push CI. | Manual local builds, unverified |
| Vitest + Playwright | Unit tests plus realtime, media and device smoke. | Jest with extra setup, or manual testing only |
| Java WebView APK | Installable shell with native bridges, no Gradle. | Kotlin rewrite, duplicating the client; Capacitor, heavier |

React and Vite produce a static bundle, Tailwind keeps one token source and GSAP adds motion without a second renderer. Express, `node:sqlite` and Socket.IO share one process and file. PDF, GraphQL and AI mount beside REST, so one failure does not stop core flows; cloud and Firebase defaults keep it runnable without secrets.

## 4. Comparison with the native Android version

The reference (`/run/media/anax/EXTRA/apps/ielts-prep-bd/`) uses Kotlin/Compose, Firebase/Firestore, Media3, Gemini and Mapbox; the submission is a separate React implementation, not a port.

| Area | Status | Native Android | Submitted web app | Why |
|---|---|---|---|---|
| Accounts | Shared | Phone and Google via Firebase | Email/password, Google, demo accounts | Firebase phone auth needs billing and a real SMS provider |
| Practice | Shared | Four-skill Compose screens | Timed player, scoring, review | Shared scope; web adds pagination and history |
| Lessons | Shared | Media3 with offline download | YouTube embed and HTML5 audio | Offline video needs native storage |
| Mock exams | Native-only | 160-minute exams | Not routed | Time after the 23 items; router can accept it |
| Centers | Shared | Mapbox, simulated SSLCommerz | Maps embed, geolocation sort, booking | Payments need merchant credentials |
| Community | Web-only | Not in the reference | Posts, comments, likes, ratings | Items 2, 3, 4 and 7 need a social surface |
| AI | Shared | Gemini features | Coach with Gemini, free LLM, offline | One generative feature; the badge is honest |
| Study tools | Mixed | Destinations, Open Library, vault | Upload vault, ERD, progress PDF | Those modules were native-only and are queued |
| Grading | Native-only | Real multimodal grading | Word-count writing band, self-assessed speaking | Multimodal needs a paid model and audio upload |
| Delivery | Both | Native APK, offline storage | PWA plus a 41 KB WebView APK | One codebase, one demo path |

Most gaps are platform or time, not product disagreement: native code holds offline video, Mapbox, Firestore listeners and multimodal calls. The web build prioritised the 23 graded items and a phone artifact; native modules remain queued.

## 5. Verification and evidence

| Gate | Command or artifact | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | Pass |
| Tests | `npm test` — 20 tests in 6 files | 20/20 pass |
| Build | `npm run build` | Pass |
| Smoke | `npm run smoke` | Pass |
| Realtime | `npm run smoke:realtime` | Pass |
| Rubric sweep | `npm run smoke:rubric` | Pass |
| APK suite | `scripts/apk-webview-qa.mjs`, Moto G7 Power, Android 15 | 15/15, before last fixes |
| Secure context / PWA | Context, service worker, manifest, mic API; `npm run check:pwa` | Pass; installability errors `[]` |
| S3 adapter | Upload against `s3rver` | `provider: "s3"`, URL 200 |
| AI | Live prompt and offline path | `free-llm` reply; fallback works |
| ERD | `docs/ERD.pdf` | 14 tables, 117 columns, A3 |
| Showcase | `docs/showcase/ielts-prep-bd-showcase.pdf` | 19 pages, about 1.5 MB |

The APK result predates the last fixes (cover upload, feed realtime, auth aliases, profile email/phone, SVG rejection, practice audio, writing chart). Those were checked in Chromium at 360/390 px and by smoke, but the device run should be repeated on reconnect. The claim is "15/15 at that run", not on the final tree.

## 6. Known limitations

- **Crystal Report.** A Crystal-style PDFKit report, not an SAP `.rpt`; SAP Crystal is Windows-only.
- **Cloud storage.** S3/MinIO and Cloudinary adapters exist and S3 was tested against `s3rver`; the demo uses local disk without credentials.
- **Phone verification.** Without Twilio the app shows the demo code. No real SMS gateway is claimed.
- **AI coach.** Live answers need a key or the free tier, roughly one reply per 45 seconds per IP; the offline coach is canned.
- **Microphone.** On this LineageOS GSI `AudioRecord` fails with `-38` despite permission. Recording needs a working audio HAL.
- **Geolocation and install.** Both need HTTPS or `localhost`; LAN HTTP still shows the map embed.
- **Docker.** Files and CI exist, but Docker is not installed here, so no local container run is claimed.
- **GraphQL UI.** GraphiQL is off in production; use a POST query or the dev server.
- **Google OAuth.** The APK keeps auth inside the WebView via Firebase `signInWithRedirect` and `/auth/google/return`; the Google email-entry page was verified on device, but a real account sign-in was not performed here. Abandoning the flow leaves the auth buttons disabled for up to 45 seconds, after which a timeout re-enables them. Email/password and one-tap demo always work in the APK.
- **Item 24.** No details announced; nothing implemented or claimed.

## 7. Conclusion

All 23 required features ship in one React/Express codebase, plus a signed Android shell. Comments, reactions and ratings reach a second client over Socket.IO; username checks, verification and sessions use SQLite; uploads carry a truthful provider label; ERD and report are generated; TensorFlow.js predicts locally; the coach names its provider. Verification shows typecheck, 20 tests, build, three smoke suites and a 15/15 device pass that predates the final fixes.

The queue is item 24, a refreshed APK run, and native-only modules — mock exams, destinations, Open Library, offline video, multimodal grading — if they enter scope. The seams exist: a router, a screen and the storage/AI adapters.

## Sources

- `Mobile Apps.pdf` — brief, 23 features, item 24
- `docs/specs/01-rubric-matrix.md` — route/API/demo map
- `docs/specs/10-instructor-brief.md` — deltas
- `state.md` — verification and limitations
- `README.md` — run, Google sign-in, APK
- `package.json` — dependencies and scripts
- `docs/ARCHITECTURE.md` — system design
- `docs/qa/README.md` — device results
- `src/lib/firebase.ts`, `src/lib/session.tsx`, `src/screens/auth.tsx`, `server/routes/auth.ts` — Google sign-in
