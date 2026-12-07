# QA and Defense Demo

## 23-item acceptance matrix

Pass only when the observable result below is shown in the browser or downloaded artifact.

| # | Check | Observable pass criterion |
|---:|---|---|
| 1 | ERD PDF | `/progress` ERD tab opens; zoom stays sharp; downloaded `ERD.pdf` opens outside the browser. |
| 2 | Live comments | Client A posts on a detail page; Client B sees the comment without refresh. |
| 3 | Live reactions | A likes a post; B's like count changes without refresh; repeat toggles or changes vote once. |
| 4 | Username check | Registering `nadia` says taken; a fresh username reports available after typing. |
| 5 | Email + phone verification | Email preview/demo code and phone demo code complete; profile flags both verified. |
| 6 | Multi-input forms | Composer accepts title, body, category, skill and visibility; booking has labeled inputs and selects. |
| 7 | Ratings | Submit 1–5 stars for a center and app; displayed average/count update, including on the second client. |
| 8 | Pagination | Feed page 1 → 2 changes records and URL state; previous/next bounds are correct. |
| 9 | Audio/video | YouTube lesson plays; listening audio starts, pauses and resumes. |
| 10 | Maps/location | Centers map embeds; allowed location sorts nearest first and shows distance/pin. |
| 11 | Session/JWT | Profile shows session expiry; logout clears access; protected route returns to login. |
| 12 | On-device ML | Predictor loads in browser; changing an input slider changes the displayed band without API dependence. |
| 13 | Upload/gallery | Upload an allowed image; it appears in the post and profile vault; reject disallowed/over-8MB file. |
| 14 | Datepicker | Select an exam date and a booking date; both remain visible in their forms. |
| 15 | GSAP motion | Home → Community has the route transition and count-up; reduced-motion preference suppresses transforms. |
| 16 | Tailwind tokens | UI uses theme tokens; inspected controls retain the Ink & Marigold palette and no stray hard-coded palette. |
| 17 | Git + Vite | Show `web-rubric-23`, Vite production build success and CI workflow in repository. |
| 18 | GraphQL | Development GraphiQL query for lessons and stats returns typed data. |
| 19 | REST | `/api/health` returns `{ok:true, version}`; primary feature screens load through `/api`. |
| 20 | Progress report | Authenticated download opens a PDF with progress tables and chart. |
| 21 | React PWA | Chrome offers install; installed app launches standalone with correct app name/icon. |
| 22 | Docker/CI | Show Dockerfile, compose and CI workflow; CI includes install, typecheck, test and build. |
| 23 | AI coach | Ask for a 7-day study plan; receive a useful reply and a truthful provider label. |

## 10-minute defense script

Use this fixed order; keep the two clients ready before starting the timer.

| Time | Demo beat | Action and pass evidence |
|---|---|---|
| 0:00–0:40 | ERD | Open Progress → ERD; zoom, download, open PDF. |
| 0:40–1:30 | Auth/verification | Register prepared test identity; show username availability, email preview/demo code, phone code and verified profile state. |
| 1:30–2:30 | Realtime, two clients | Phone and desktop open same post; submit comment and like from phone; desktop updates unrefreshed. |
| 2:30–3:10 | Ratings | Rate a center and app; show average/count update on both clients. |
| 3:10–3:45 | Pagination | Move feed page 1 → 2; show records and URL state change. |
| 3:45–4:30 | Maps | Open Centers; allow location; show map and nearest-first list. |
| 4:30–5:05 | Media | Play one YouTube lesson and one listening clip. |
| 5:05–5:40 | ML | Change predictor slider; point to immediate band change. |
| 5:40–6:20 | AI | Request a 7-day plan; show reply and provider label. |
| 6:20–7:00 | Report | Download and open progress PDF. |
| 7:00–7:40 | PWA | Show install affordance or launch installed standalone app. |
| 7:40–10:00 | CI | Show workflow and successful typecheck/test/build run; use remaining time for questions, not extra features. |

## Device protocol

1. Start `npm run seed`, then `npm run dev`; record the host LAN IP and keep phone and desktop on the same Wi-Fi.
2. Open `http://<LAN-IP>:3000` in Android Chrome; sign in using a seeded account. Keep a second browser/client signed in as the other seeded user.
3. Run primary acceptance at 390×844 CSS px, portrait, browser chrome visible; do not use DevTools during the defense.
4. Check 360px minimum width in Android Chrome responsive viewport/emulation; reload key routes and verify no horizontal scroll or clipped controls.
5. Keep network online for Socket.IO, map and media checks; use only seeded/demo data and disposable verification identity.
6. Capture one screenshot per route/state at each width; label with route, viewport and pass/fail. Hide credentials and OTPs.

## Accessibility and performance gates

- Keyboard: logical tab order, visible 2px focus ring, Escape closes modal/sheet, focus returns to trigger.
- Screen reader: landmarks, one `h1`, named controls, icon-button labels, polite live updates for comments/counts.
- Visual: body contrast ≥4.5:1, large text ≥3:1, UI boundaries ≥3:1; status includes word/icon, never color alone.
- Layout: 200% zoom and both widths work; targets ≥44×44px; labels and errors remain associated with inputs.
- Motion: reduced-motion preference removes transforms while preserving useful state changes.
- Performance: on LAN, cold mobile LCP <2.5s; no visible layout shift during font, image or data load (CLS target 0); loading states reserve final space.

## Failure recovery

- App/API unavailable: restart `npm run dev`, confirm API health, then reload both clients; do not switch to localhost on phone.
- Seed mismatch: rerun `npm run seed` before demo; use the documented demo credentials and avoid mutating the only seed account.
- Verification email/SMS unavailable: use development preview URL/demo code panel; show the verified-state transition, not a real delivery claim.
- Socket event missing: confirm both clients are signed in, join the same post, reconnect once; retry with a seeded post and disclose any remaining failure.
- Location denied: show the center list and map; use the provided location action after enabling Chrome permission. Do not claim distance sorting without coordinates.
- External media/map unavailable: retry once on Wi-Fi; explain the external dependency and continue to ML. Never imply playback succeeded if it did not.
- AI provider unavailable: use the deterministic fallback and show its provider label; if all AI paths fail, capture the error and continue.
- PDF/PWA/CI artifact missing: report it as failed, show the available committed source/artifact, and continue; do not substitute a fabricated success screenshot.
