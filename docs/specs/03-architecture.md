# Architecture

**Status:** v1.0

## 1. Topology

```
Android phone / desktop browser
        │  HTTPS (LAN in dev)
        ▼
┌──────────────────────────────┐
│ React 19 PWA (Vite)          │
│ Router · Tailwind · GSAP     │
│ TensorFlow.js · Socket.IO    │
└──────────────┬───────────────┘
               │ /api, /graphql, /socket.io, /uploads
               ▼
┌──────────────────────────────┐
│ Express 5 (Node 26)          │
│ REST · GraphQL Yoga · JWT    │
│ Socket.IO · Multer · PDFKit  │
│ Nodemailer · AI adapter      │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│ SQLite (node:sqlite)         │
│ data/ielts.db                │
│ uploads/ (local default)     │
└──────────────────────────────┘
```

Optional adapters: Cloudinary or S3/MinIO for uploads, Gemini or OpenAI-compatible LLM for AI, SMTP/Twilio for verification. All have working local fallbacks.

## 2. Folder structure

```
server/
  index.ts              Express app, static uploads, Vite proxy in dev
  db.ts                 node:sqlite connection, migrate(), helpers
  schema.sql            canonical schema
  auth.ts               scrypt hashing, JWT, requireAuth middleware
  sockets.ts            Socket.IO setup and room helpers
  storage.ts            local/Cloudinary/S3 upload adapter
  mail.ts               Ethereal/SMTP email + demo SMS
  ai.ts                 provider adapter
  seed.ts               idempotent demo data
  routes/
    auth.ts users.ts posts.ts comments.ts reactions.ts ratings.ts
    uploads.ts lessons.ts practice.ts centers.ts bookings.ts reports.ts
  graphql.ts            Yoga schema + resolvers
  __tests__/            API and unit tests
src/
  main.tsx              root, router, providers
  App.tsx               route table + shell
  index.css             Tailwind v4 @theme + fonts + base
  lib/
    api.ts              typed fetch wrapper
    socket.ts           shared socket client
    session.tsx         auth context + /session bootstrap
    gsap.ts             transitions, reveal, count-up
    format.ts           dates, bands, numbers
  components/design/    primitives (see 02-design-system)
  components/app/       BottomNav, SideRail, AppShell, PageHeader
  features/
    auth/ home/ community/ practice/ learn/ centers/ progress/ profile/ coach/
  screens/              route-level screens
public/
  fonts/                Manrope + Newsreader TTF
  ml/model.json         trained TF.js model
  icons/ manifest.webmanifest
docs/
  specs/                this pack
  ERD.svg ERD.pdf
scripts/
  train-band-model.mjs
  build-erd.mjs
data/                   gitignored: ielts.db, uploads/
```

## 3. Runtime

- Web dev: `vite` on `0.0.0.0:3000`, proxy `/api`, `/graphql`, `/socket.io`, `/uploads` to `8787`.
- API dev: `tsx watch server/index.ts` on `0.0.0.0:8787`.
- Production: `npm run build` → `dist/`; `npm start` serves `dist/` and the API on `8787`.
- One command for demos: `npm run dev`.
- Environment: `.env` loaded by the server only. `VITE_*` values are public.

## 4. Auth flow

1. `POST /api/auth/register` creates a user with scrypt hash, unique username/email/phone.
2. Server creates a session row and sets `ielts_session` (httpOnly, sameSite=lax, 7 days).
3. `GET /api/auth/session` returns `{ user, exp, jti }`; the client stores it in context.
4. Protected routes call `requireAuth`, which verifies the JWT, checks the session row, and attaches `req.user`.
5. Logout deletes the session row and clears the cookie.
6. Verification codes are hashed at rest, expire in 10 minutes, max 5 attempts.

## 5. Real-time

Socket.IO authenticates on handshake from the cookie. Rooms: `user:<id>`, `post:<id>`, `feed`, `centers`.
Events are listed in `05-api-graphql.md`. Mutations write to SQLite first, then broadcast. Clients apply the optimistic update and reconcile on the event.

## 6. Uploads

`POST /api/uploads` (multipart) → `storage.put()` → `{ url, provider }`. Default `local` writes to `data/uploads/<uuid>.<ext>` and returns `/uploads/...`. `cloudinary` uses unsigned upload; `s3` uses the S3-compatible endpoint (MinIO). MIME allowlist: images + PDF. Max 8 MB.

## 7. ML

`scripts/train-band-model.mjs` trains a small dense network on a deterministic synthetic dataset (study hours, mock count, accuracy, vocabulary, confidence → band) and writes `public/ml/model.json` + weights. The browser loads it with `tf.loadLayersModel` and predicts on slider input. No server call.

## 8. AI

`server/ai.ts` tries Gemini (`GEMINI_API_KEY`), then an OpenAI-compatible free endpoint (`AI_BASE_URL`, default Pollinations), then a deterministic study-coach fallback. The response includes `provider` so the UI can be honest about the source. The prompt is bounded (max 800 chars) and the endpoint is rate-limited per session.

## 9. PDF and ERD

- Progress report: PDFKit server-side, tables + bar chart, streamed from `GET /api/reports/progress.pdf`.
- ERD: `scripts/build-erd.mjs` lays out entities from a schema description into SVG; `svg-to-pdfkit` writes a vector PDF. Both are committed.

## 10. PWA

`manifest.webmanifest` with name, short_name, theme `#F6F1E7`, display standalone, icons 192/512. A minimal service worker caches the shell and fonts; API requests are network-first. Install prompt appears after the second visit.

## 11. Docker and CI

- `Dockerfile`: stage 1 build web, stage 2 run Node with `server/` + `dist/`.
- `docker-compose.yml`: app + optional `minio` profile for S3 uploads.
- `.github/workflows/web-ci.yml`: install, typecheck, test, build. Android workflow untouched.
- Docker is not installed on the demo machine; local demo uses npm.

## 12. Error format

```json
{ "error": { "code": "USERNAME_TAKEN", "message": "That username is already claimed." } }
```

HTTP status: 400 validation, 401 auth, 403 forbidden, 404 missing, 409 conflict, 429 rate limit, 500 server. The client shows `message` inline; never a raw stack.
