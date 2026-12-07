# Spec Pack — IELTS Prep BD, Web Edition

**Status:** v1.0, 2026-12-07
**Branch:** `web-rubric-23`
**Source of truth:** this folder. When code and spec disagree, the spec wins until changed deliberately.

## Reading order

| File | Purpose |
|---|---|
| `00-product.md` | Intent, audience, scope, constraints, approximations |
| `01-rubric-matrix.md` | The 23 evaluation items → route, API, demo step |
| `02-design-system.md` | Ink & Marigold tokens, type, primitives, motion, layout |
| `03-architecture.md` | Stack, folders, runtime, auth, sockets, uploads, ML, AI, PDF, PWA |
| `04-data-model.md` | Tables, relationships, invariants, seed data |
| `05-api-graphql.md` | REST endpoints, socket events, GraphQL schema, limits |
| `06-features/*.md` | One implementation contract per feature cluster |
| `07-screens.md` | Per-route layout, states and GSAP moment |
| `08-qa-demo.md` | Acceptance matrix, device protocol, 10-minute demo script |
| `09-agent-workflow.md` | Model routing, file ownership, context packs, done gates |
| `10-instructor-brief.md` | Deltas against `Mobile Apps.pdf`, defense notes, item 24 TBD |

## How an agent consumes a spec

1. Read `00`, `01`, `02`, and the one feature file you own.
2. Read only the foundation files your feature imports: `src/lib/*`, `src/components/design/*`, `src/components/app/AppShell.tsx`.
3. Never edit a file another agent owns. One writer per file.
4. Before finishing, run `npx tsc -p tsconfig.json --noEmit` and report only errors in your files. Do not run `npm run build` while other agents share the tree.
5. Return: files changed, 5-line summary, API mismatch list.

## Current wave status

- **Specs:** complete.
- **API + schema + seed:** complete and smoke-tested.
- **Design system + shell + client:** complete; production build green.
- **Screens:** all routes wired — auth/verification/onboarding, home, community + post detail, practice catalog + timed player, learn + lesson player, centers + map + booking, progress + ERD + predictor, profile + vault, AI coach.
- **Artifacts:** `public/ml/model.json`, `docs/ERD.svg`, `docs/ERD.pdf`, PNG PWA icons.
- **Pipeline:** Dockerfile, compose (optional MinIO profile), GitHub Actions, Vitest.
- **Verification:** typecheck, 18 unit tests, production build, API flows (register → verify email/phone → upload → avatar → logout), reading attempt → band, lesson completion, booking + cancellation, community post/comment, two-client Socket.IO UI, PWA installability (no manifest or service-worker errors).
- **Pending:** real Android device pass at 360 px; Lighthouse; final demo rehearsal.

## Commands

```bash
npm install
npm run dev        # API 8787 + web 3000
npm run seed       # reset and seed the demo database
npm run train:ml   # retrain the band model
npm run build:erd  # regenerate SVG + PDF ERD
npm test
npm run typecheck
npm run build
npm run smoke          # requires the dev server and Playwright
npm run smoke:realtime # two-client Socket.IO check
npm run smoke:rubric   # ML, ratings, pagination, media, maps, PDFs
npm run check:pwa      # against a preview server on :4173
npm run shots          # screenshots to /tmp/opencode/ui
npm run qa:device      # real phone via adb reverse + CDP
npm run qa:device:details
```
