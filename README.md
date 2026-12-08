# IELTS Prep BD — Ink & Marigold PWA

A mobile-first IELTS preparation workbook for Bangladeshi candidates. React 19 PWA on the client, Express 5 + SQLite on the server, Socket.IO for live updates, and TensorFlow.js for on-device band prediction.

Built against the instructor brief in `Mobile Apps.pdf` (23 required features plus item 24, still TBD). The honest deltas — cloud storage, Crystal Report and the free LLM tier — are recorded in [`docs/specs/10-instructor-brief.md`](docs/specs/10-instructor-brief.md).

## Run it

```bash
npm install
npm run seed      # reset the demo database
npm run dev       # API :8787 + web :3000
```

Open `http://localhost:3000`.

| Demo account | Password |
|---|---|
| `demo@ielts.bd` | `demo1234` |
| `nadia@ielts.bd` | `nadia1234` |

The sign-in screen also has one-tap demo buttons. No external account is required: AI, uploads, email and SMS all have local fallbacks.

**Google sign-in.** Both auth tabs have *Continue with Google*. The Firebase Web SDK opens Google's account picker and returns a Firebase ID token; `POST /api/auth/google` verifies it against Google's public keys (project id only — no service account or client secret) and issues the same httpOnly session cookie as password login. New Google emails get an account with a derived username; existing emails are linked. Firebase settings are in `.env.example`. Google must authorise the origin: `localhost` works by default; add `192.168.0.230` (or your LAN IP) to Firebase **Authorized domains** for LAN demo. In the browser the SDK uses a popup. The Android WebView shell instead whitelists Google/Firebase auth hosts, presents a Chrome-like user agent, and uses Firebase `signInWithRedirect`; the result returns to `/auth/google/return`, which exchanges the ID token for the normal session cookie. The Google email-entry page was verified rendering inside the WebView on a Moto G7 Power; completing it needs a real Google account. If the flow is abandoned, the auth controls re-enable after a 45-second timeout. Email/password and one-tap demo always work in the APK.

### Android APK

`android-apk/` is a small native WebView shell around the same PWA. It adds the file picker, microphone/location prompts, cookie-aware downloads and back navigation that a browser tab normally provides. Build it with the Android SDK tools; no Gradle or Android Studio is required:

```bash
cd android-apk
./build.sh                 # writes android-apk/ielts-prep-bd.apk
adb install -r ielts-prep-bd.apk
```

The APK defaults to `http://192.168.0.230:8788`. Long-press the "IELTS Prep BD" wordmark on the splash or error screen to change the server address.

For the full secure-context features (microphone recording, live geolocation, service worker/PWA), use the USB-localhost mode:

```bash
adb reverse tcp:8788 tcp:8788
adb shell am force-stop bd.ielts.prep
adb shell am start -n bd.ielts.prep/.MainActivity --es server_url http://localhost:8788
```

The LAN HTTP origin is fine for every other feature, including the embedded Google Map. The production server is started with:

```bash
npm run build
PORT=8788 NODE_ENV=production npm start
```

The progress report uses a native download bridge (`window.AndroidDownload`) so it saves through MediaStore even on ROMs without the DownloadManager service. In a browser it falls back to the normal PDF URL.

## What is implemented

- **Auth and verification** — register, debounced live username check, email and phone OTP flows, onboarding, JWT httpOnly sessions, visible session expiry.
- **Community** — post composer with image upload, category/skill/visibility selects, feed filters, server pagination, comments with one-level replies, likes/dislikes, star ratings, all live over Socket.IO.
- **Practice** — skill/difficulty filters, paginated library, timed reading/listening/writing/speaking player, scoring, answer review, attempt history, bands.
- **Learn** — paginated strategy lessons, YouTube player, saved progress and completion.
- **Centers** — map embed, geolocation distance sort, ratings, datepicker booking, live seat counts, cancellation.
- **Progress** — per-skill bands, attempt trend, app rating, TensorFlow.js predictor, ERD viewer, Crystal-style PDF report.
- **Profile** — editable details, upload vault (local / S3 / Cloudinary provider labels), avatar selection, bookings, app rating, session panel.
- **AI coach** — Gemini if `GEMINI_API_KEY`, then Pollinations' OpenAI-compatible endpoint, then a deterministic offline coach. The provider badge is always truthful.

## Stack

| Layer | Choice |
|---|---|
| Client | React 19, TypeScript, Vite 6, Tailwind v4, GSAP, Socket.IO client |
| Server | Express 5, `node:sqlite`, Socket.IO, JWT cookie, Zod, PDFKit |
| API surface | REST under `/api`, GraphQL Yoga at `/graphql` |
| ML | TensorFlow.js model in `public/ml/` |
| Storage | Local disk by default; S3/MinIO or Cloudinary adapters |
| Delivery | Dockerfile, Compose (optional MinIO profile), GitHub Actions |

## Useful commands

```bash
npm run typecheck
npm test                 # 20 tests
npm run build
npm run smoke            # API + UI flow (needs dev server + Playwright)
npm run smoke:realtime   # two-client Socket.IO check
npm run smoke:rubric     # ML, ratings, pagination, media, maps, PDFs
npm run check:pwa        # manifest + service worker, preview on :4173
npm run qa:device        # real Android via adb reverse + CDP
npm run qa:device:details
node scripts/apk-webview-qa.mjs   # the installed APK over WebView DevTools
npm run build:erd        # regenerate docs/ERD.svg + PDF
npm run train:ml         # retrain the band model
```

## Repository map

| Path | Contents |
|---|---|
| `src/` | React client: screens, feature components, design system, client libraries |
| `server/` | API, schema, seed, sockets, AI, storage, PDF report |
| `docs/specs/` | Product, rubric matrix, architecture, data model, API, feature and QA specs |
| `docs/qa/` | Real-device evidence and reproduce commands |
| `docs/ERD.pdf` | Scalable ERD for submission |
| `public/` | PWA manifest, service worker, icons, fonts, ML model, ERD copies |
| `app/`, `gradle/` | Original Android native app, kept as a reference; the shipped client is React |
| `android-apk/` | Native WebView shell, build script and signed debug APK |
| `scripts/` | Seed-adjacent utilities, QA, screenshots, ERD and ML generation |

## Environment

Copy `.env.example` to `.env` only if you need the optional adapters. Everything below is optional:

- `GEMINI_API_KEY` or `AI_API_KEY` — live LLM without the free-tier delay.
- `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` — S3/MinIO uploads.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_UPLOAD_PRESET` — Cloudinary uploads.
- `SMTP_*` — real email; otherwise a preview URL is shown.
- `TWILIO_*` — real SMS; otherwise the demo panel shows the code.
