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

### Android

The app is a PWA. Open the LAN URL in Chrome/Brave and install it from the browser menu on an HTTPS origin (or `localhost`). For a USB-tethered demo:

```bash
adb reverse tcp:3000 tcp:3000   # dev app
adb reverse tcp:8788 tcp:8788   # production build, installable PWA
```

`http://localhost:8788` is a secure context, so the install prompt and service worker work there. The LAN URL is fine for every feature except install/service-worker, which browsers restrict to secure origins.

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
| `app/`, `gradle/` | Original Android native app, untouched on this branch |
| `scripts/` | Seed-adjacent utilities, QA, screenshots, ERD and ML generation |

## Environment

Copy `.env.example` to `.env` only if you need the optional adapters. Everything below is optional:

- `GEMINI_API_KEY` or `AI_API_KEY` — live LLM without the free-tier delay.
- `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` — S3/MinIO uploads.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_UPLOAD_PRESET` — Cloudinary uploads.
- `SMTP_*` — real email; otherwise a preview URL is shown.
- `TWILIO_*` — real SMS; otherwise the demo panel shows the code.
