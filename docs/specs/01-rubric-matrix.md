# Rubric Matrix — 23 Items

Every row must have a route, an API/socket path, and a demo step. A row is only "done" when the demo step passes on the phone.

| # | Requirement | Implementation | Route / API | Demo step |
|---|---|---|---|---|
| 1 | ERD as scalable PDF | `docs/ERD.svg` + `docs/ERD.pdf` generated from the SQL schema; in-app viewer | `/progress` → ERD tab; `GET /ERD.pdf` | Open ERD in app, zoom, download PDF |
| 2 | Real-time commenting | `comments` table + Socket.IO room `post:<id>`; optimistic insert | `POST /api/posts/:id/comments`; `comment:created` | Comment from phone, see it appear on desktop without refresh |
| 3 | Like/dislike live count | `reactions` unique per user/target; transaction; broadcast | `POST /api/reactions`; `reaction:updated` | Like from phone, count changes on desktop instantly |
| 4 | Unique username live check | Debounced `GET /api/users/username-available`; DB unique index | Register + Profile | Type `nadia`, see "taken"; type a new name, see "available" |
| 5 | Email + phone verification | 6-digit codes; Gmail-style step flow; Ethereal email + demo SMS panel | `/auth/verify`; `POST /api/auth/verify/request`, `/confirm` | Verify email, open test inbox; verify phone with shown code |
| 6 | Multiple textboxes/dropdowns | Post composer and booking form with 4+ inputs and 2+ selects | `/community` composer; `/centers/:id` | Create a post with title, body, category, skill, visibility; book a slot |
| 7 | Rating system | 1–5 stars per center and per post; overall app rating; live aggregates | `POST /api/ratings`; `rating:updated` | Rate a center and the app; averages update live |
| 8 | Pagination | Server-side `page`/`pageSize`/`total` | Feed, lessons, practice, centers | Page 1 → 2 on the feed; URL keeps state |
| 9 | External audio/video | YouTube iframe from DB; HTML5 audio for listening | `/learn/:id`, `/practice/test/:id` | Play a YouTube lesson and a listening clip |
| 10 | Google Maps + live location | Keyless Maps embed iframe; browser geolocation; distance sort | `/centers` | Allow location, see nearest center first, map pin |
| 11 | Session/JWT | JWT httpOnly cookie, `sessions` table, visible claims panel | `/profile`; `GET /api/auth/session` | Show session expiry; log out; protected route redirects |
| 12 | On-device ML | TensorFlow.js MLP trained by `npm run train:ml`; prediction in browser | `/progress` → Predictor | Move sliders; band prediction updates instantly |
| 13 | Upload + display + cloud | `uploads` table; local disk default; Cloudinary/S3 adapter; gallery | `POST /api/uploads`; `/profile` vault | Upload a photo, see it in the post and gallery |
| 14 | Datepicker | `react-day-picker` calendar | Exam date in onboarding; booking date | Pick exam date and booking date |
| 15 | GSAP animations | Route transitions, staggered cards, count-ups, band needle | Global | Navigate Home → Community; observe transition and count-up |
| 16 | Tailwind CSS | Tailwind v4 `@theme` tokens | All screens | Inspect a token-driven utility; no hardcoded palette |
| 17 | Git + Vite | Branch `web-rubric-23`, Vite build, npm scripts, GitHub Actions | `npm run build` | Show `git log`, `vite build` output, CI file |
| 18 | GraphQL | GraphQL Yoga at `/graphql` | `/graphql` | Run a query for lessons and stats in the GraphiQL page |
| 19 | REST | Express routers under `/api` | All feature APIs | Show network tab or `/api/health` |
| 20 | Crystal-style report (PDFKit; SAP Crystal Reports is Windows-only) | PDFKit progress report with grouped tables, per-skill bars and activity counts | `GET /api/reports/progress.pdf` | Download and open the PDF |
| 21 | Modern framework | React 19 + Vite + TypeScript PWA | `/` | Install to home screen |
| 22 | Docker/CI | Multi-stage Dockerfile, compose, `.github/workflows/web-ci.yml` | repo | Show CI workflow; local demo via npm |
| 23 | Generative AI | AI coach adapter: Gemini if key, free LLM fallback, offline fallback | `/coach`; `POST /api/ai/coach` | Ask for a 7-day study plan; receive generated answer |

## Acceptance gates

- No row may depend on a local-only artifact that is not committed (except the database and uploads, which are seeded).
- Rows 2, 3, 4, 7 must be demonstrated with two clients (phone + desktop) in the same session.
- Rows 1, 20 must open as PDFs outside the browser.
- Row 5 must show the verification state changing on the profile.
- Row 22 is satisfied by the CI workflow; Docker is not required on the demo machine.
