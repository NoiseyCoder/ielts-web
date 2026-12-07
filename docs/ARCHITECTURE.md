# Architecture

The shipped product is a React 19 PWA served by an Express 5 API. The original Kotlin/Compose app under `app/` is kept as a reference only; this document describes the running system.

```
┌──────────────────────────────────────────────────────────────┐
│ React 19 + Vite + Tailwind v4 + GSAP                         │
│ screens: auth, home, community, practice, learn, centers,    │
│          progress, profile, coach                            │
│ libs: session, api client, socket.io client, TensorFlow.js   │
└───────────────┬──────────────────────────────┬───────────────┘
                │ REST /api, GraphQL /graphql   │ Socket.IO
                ▼                              ▼
┌──────────────────────────────────────────────────────────────┐
│ Express 5                                                     │
│  JWT httpOnly session cookie · Zod validation · rate limits   │
│  PDFKit progress report · AI provider chain · storage adapter  │
└───────────────┬──────────────────────────────┬───────────────┘
                │                              │
                ▼                              ▼
        node:sqlite (data/ielts.db)     local disk / S3 / Cloudinary
```

## Client

- **Routing** — `src/App.tsx`. Public auth routes (`/auth`, `/auth/login`, `/auth/register`) and a protected shell. Login is enforced by `RequireUser`; the session is restored from `/api/auth/session` on boot.
- **Design system** — `src/components/design/` (Button, Card, Field, Select, DatePicker, Rating, Pagination, Toast) on Tailwind v4 tokens in `src/index.css`. The visual language is Ink & Marigold.
- **State** — `src/lib/session.tsx` owns the user/session; screens fetch their own data through `src/lib/api.ts`. There is no global store.
- **Realtime** — `src/lib/socket.ts` connects after login. Feed subscribers listen for `post:created`, `reaction:updated`, `rating:updated` and `comment:created`; post detail joins `post:<id>`.
- **ML** — `src/features/progress/` lazy-loads the TensorFlow.js model from `public/ml/` only when the predictor is visible. The sigmoid output is mapped back to the 4–9 band range in `predictor.ts`.
- **PWA** — `public/manifest.webmanifest`, `public/sw.js`, registered in `src/main.tsx`. Installability requires HTTPS or `localhost`.
- **Android shell** — `android-apk/` wraps the same PWA in a WebView with a file picker, audio/location permission prompts, cookie-aware downloads and back navigation. `window.AndroidDownload.saveReport(url)` is the native download bridge.

## Server

- **Entry** — `server/index.ts`: JSON/cookie parsers, CORS, `/api/*` routers, `/graphql` (GraphQL Yoga), `/uploads` static files, `/ERD.pdf`, then the built client from `dist/`.
- **Database** — `server/schema.sql` defines 14 tables; `server/db.ts` opens `node:sqlite` and exposes `get`, `all`, `run`, `transaction`, `uuid`, `now`.
- **Auth** — `server/auth.ts`: scrypt password hashes, random session rows, 7-day JWT in an httpOnly `SameSite=Lax` cookie. The `Secure` flag follows the request transport, so a LAN HTTP demo can hold a session while HTTPS deployments stay protected.
- **Realtime** — `server/sockets.ts`: every authenticated socket joins `feed`, `centers` and `user:<id>`. Comment/reaction/rating writes emit to `post:<id>` and `feed` so both the feed and the detail screen update without a reload.
- **Uploads** — `server/storage.ts`: local disk by default; S3/MinIO and Cloudinary adapters are selected by environment variables. Only JPEG/PNG/WebP/GIF/PDF are accepted (SVG is rejected), and `/uploads` is served with `X-Content-Type-Options: nosniff`.
- **Reports** — `server/routes/reports.ts` builds a grouped PDF with PDFKit from live bands, attempts and activity. This is a Crystal-style report, not an SAP `.rpt`.
- **AI** — `server/ai.ts` tries Gemini (`GEMINI_API_KEY`), then Pollinations' OpenAI-compatible endpoint, then a deterministic offline coach. The provider returned to the client is the provider that actually answered.
- **Verification** — email/phone codes are hashed with a 10-minute expiry and five attempts. With real SMTP/Twilio configured the code is never returned; on the local demo paths (Ethereal/JSON mail, no Twilio) the code is shown in the UI so the flow is demonstrable.

## Data model

`users`, `sessions`, `verification_codes`, `posts`, `comments`, `reactions`, `ratings`, `uploads`, `practice_tests`, `attempts`, `lessons`, `lesson_progress`, `centers`, `bookings`. The ERD is generated from the same schema into `docs/ERD.pdf` and `public/ERD.pdf`.

## Security and operations

- Zod schemas validate every write; rate limits protect login and verification.
- Post visibility is enforced on read: non-public posts are only returned to their author.
- The demo JWT secret and CORS defaults are development values; set `JWT_SECRET` for a public deployment.
- `Dockerfile`, `docker-compose.yml` (optional MinIO profile) and `.github/workflows/web-ci.yml` provide the container/CI path.
- Tests: `npm test` (20 unit tests), `npm run smoke`, `smoke:realtime`, `smoke:rubric`, `check:pwa`, plus real-device and APK WebView QA.
