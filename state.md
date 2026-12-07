# STATE — IELTS Prep BD

**Status: paused for morning testing.** Work stopped after the APK shell, the audit fixes, the regenerated ERD, the practice-content repair and the showcase PDF were saved. Commit/tag: see `git log -1` and tag `web-apk-demo`.

Last updated: 2026-12-08 (night).

---

## 1. Where the app is now

- **Brief coverage:** all 23 required features are implemented. Item 24 is still TBD (no details announced).
- **Client:** React 19 + Vite + Tailwind v4 PWA. **Server:** Express 5 + `node:sqlite` + Socket.IO + JWT httpOnly cookie. **ML:** TensorFlow.js in the browser.
- **Android:** a real signed APK exists at `android-apk/ielts-prep-bd.apk` (41 KB, package `bd.ielts.prep`). It is a native WebView shell around the same PWA, not a Kotlin rewrite.
- **API/PWA servers are running:** web/API on `:8787` + Vite `:3000`, production build on `:8788`. Health checks returned 200 at pause time.
- **Phone:** disconnected (`adb devices` empty) at pause time. The installed APK was last pointed at `http://localhost:8788` (USB secure mode), so after reconnecting either:
  - `adb reverse tcp:8788 tcp:8788`, then open the app, **or**
  - long-press the “IELTS Prep BD” splash wordmark and set `http://192.168.0.230:8788`.
- **Deliverable PDF:** `docs/showcase/ielts-prep-bd-showcase.pdf` (19 pages, ~1.5 MB) maps every brief item to a screen, demo steps and evidence, and includes the native-app comparison, APK test report, bug log and screenshots.

### Demo accounts

| Account | Password | Role |
|---|---|---|
| `demo@ielts.bd` | `demo1234` | Arif Hossain, band 7.0 target |
| `nadia@ielts.bd` | `nadia1234` | Second client for realtime |

### Run commands

```bash
npm install
npm run seed            # optional reset; wipes demo posts/bookings/sessions
npm run dev             # API :8787 + web :3000
# production
npm run build
PORT=8788 NODE_ENV=production npm start
```

---

## 2. What changed in this pass

### Android APK (new)

- `android-apk/AndroidManifest.xml`, `res/`, `java/bd/ielts/prep/MainActivity.java`, `build.sh`.
- Java-only WebView shell built with SDK `aapt`/`javac`/`d8`/`zipalign`/`apksigner`; no Gradle needed.
- Handles: JS/DOM storage, media playback, file chooser, microphone + location prompts, back navigation, external links, cleartext LAN HTTP, WebView remote debugging.
- Session cookie persistence: `CookieManager.flush()` on page finish/pause plus a 5-second flush loop, so a force-stop no longer signs the user out.
- Downloads: the HTML `download` attribute is ignored by WebView and this ROM lacks DownloadManager. The app exposes `window.AndroidDownload.saveReport(url)`; the report is fetched with the session cookie and saved through MediaStore to `/sdcard/Download/`.
- Server URL is stored in SharedPreferences; default `http://192.168.0.230:8788`, changeable by long-pressing the splash wordmark.
- The APK is signed with the generated debug keystore (`~/.android/debug.keystore`).

### Session / auth fixes

- `server/auth.ts`: the session cookie’s `Secure` flag now follows the actual request transport (`req.secure` or `x-forwarded-proto: https`). This was the root cause of the APK login not sticking over LAN HTTP.
- `server/routes/auth.ts` + `server/mail.ts`: demo verification codes are returned whenever delivery is local (Ethereal, JSON transport fallback, or no Twilio), even under `NODE_ENV=production`; real SMTP/Twilio keeps the code hidden. Added an offline JSON mail fallback when Ethereal is unreachable.
- `src/App.tsx`: added `/auth/login` and `/auth/register` aliases; profile sign-out and all old links now resolve.
- `src/screens/auth.tsx`: removed the signed-out “Verify a code” / “Set your target” links that bounced back to `/auth`.

### Community / feed fixes

- `src/screens/community.tsx`:
  - Cover upload now reads the correct `{ upload: { url } }` response, so composer images attach.
  - Feed subscribes to `reaction:updated`, `rating:updated` and `comment:created`, so counts update live for a second client.
  - The “Followers” visibility option was removed (there was no followers feed and it created a privacy trap).
- `server/routes/posts.ts` + `comments.ts`: non-public posts are only returned to their author.
- `server/storage.ts` + `server/index.ts`: uploads accept only JPEG/PNG/WebP/GIF/PDF (SVG rejected) and are served with `X-Content-Type-Options: nosniff`.

### Profile / verification

- `server/routes/users.ts` + `src/screens/profile.tsx` + `src/lib/session.tsx`: email and phone can now be added/changed from Profile. Duplicates are rejected; changing a value resets its verified flag; unchanged saves keep verification.
- App-rating aggregate on Profile subscribes to `rating:updated` (live across tabs).

### Practice content

- `server/seed.ts`: Campus Housing now uses `/audio/campus-housing.mp3`; Museum Tour has its own transcript/questions and `/audio/museum-tour.mp3` (no longer reuses campus housing).
- `public/audio/campus-housing.mp3` (~281 KB, 48 s) and `public/audio/museum-tour.mp3` (~295 KB, 50 s), generated from the transcripts with `edge-tts` (`en-GB-RyanNeural`).
- `src/features/practice/PracticePlayer.tsx`: accessible grouped bar chart for Writing Task 1 using seeded `chartData`; listening transcript shown only after submission.
- `data/ielts.db` rows were updated in place (no reseed); user/post/booking data was not deleted by this change.

### ERD

- `scripts/build-erd.mjs`: complete entity map, derived entity count, schema validation, dynamic 4-column layout; regenerated from `server/schema.sql`.
- Result: **14 tables / 117 columns**, one-page **A3 landscape vector PDF**, 8.5 KB. No `15 entities` text remains in the artifacts.
- `docs/ERD.pdf`, `docs/ERD.svg`, `public/ERD.pdf`, `public/ERD.svg`, `docs/ERD.md` refreshed.

### Other fixes

- `src/features/practice/PracticeCatalog.tsx`: “Clear filters” now removes skill/difficulty/page in one URL update.
- `src/screens/progress.tsx` + `src/components/design/Button.tsx`: report download uses the native bridge in the APK and a normal `/api/reports/progress.pdf` navigation in a browser.
- `README.md`: rewritten for the shipped PWA, APK build/install, USB secure mode, production start command.
- `docs/ARCHITECTURE.md`: rewritten to describe the React/Express system instead of the old Jetpack Compose app.
- `docs/qa/README.md`: APK section, 15-check results, secure-mode results, limitations.
- `scripts/apk-webview-qa.mjs`: full APK suite driven through WebView DevTools.
- `scripts/build-showcase.mjs`: generates the showcase PDF from `docs/qa/apk/` screenshots.
- `docs/qa/apk/` and `docs/showcase/`: committed screenshots and guide.

---

## 3. Verification run at pause time

| Check | Result |
|---|---|
| `npm run typecheck` | pass |
| `npm test` | 20/20 pass (6 files) |
| `npm run build` | pass |
| `npm run smoke` | pass (reading, lesson, booking, cancellation, post, comment) |
| `npm run smoke:realtime` | pass (comment + like without reload) |
| `npm run smoke:rubric` | pass (TF model, predictor, ratings, pagination, audio, YouTube, Maps, ERD, report) |
| APK WebView suite | **15/15 pass** on Moto G7 Power (LineageOS/Android 15, 360×652) |
| Secure-mode APK checks | secure context true, SW active, manifest loads, mic API available |
| S3 upload | `provider: "s3"`, object URL HTTP 200 (against local `s3rver`) |
| AI | live `free-llm` reply observed; offline fallback works |
| PWA | installability errors `[]`, SW active on localhost |
| Showcase PDF | generated, 19 pages; final page-by-page visual review was stopped mid-way |

**Important honesty note:** the 15/15 APK run predates the last batch of audit fixes (cover upload, feed realtime, auth aliases, profile email/phone, SVG, practice audio/chart, ERD). Those fixes were verified in Chromium at 360/390 px and by the smoke suite, but the APK suite should be re-run after the phone reconnects to refresh the device evidence.

---

## 4. Still to do (morning checklist)

### Must do

- [ ] Reconnect the phone and confirm `adb devices` shows `ZY323TBDZZ`.
- [ ] Point the APK at the reachable server: run `adb reverse tcp:8788 tcp:8788` (USB mode) or long-press the splash and set `http://192.168.0.230:8788`.
- [ ] Re-run `node scripts/apk-webview-qa.mjs` (forward WebView DevTools to 9223 first). Expect 15/15.
- [ ] Refresh the APK screenshots and regenerate `docs/showcase/ielts-prep-bd-showcase.pdf` if any screen changed:
  `node scripts/build-showcase.mjs`.
- [ ] Visually review the 19-page PDF once (cover, feature cards, tables, gallery). The review subagent was stopped before returning findings.
- [ ] Confirm item 24 details when the instructor announces them.

### Known limitations to state honestly

- [ ] **Crystal Report:** shipped as a Crystal-style PDFKit report, not an SAP `.rpt`. SAP Crystal Reports is Windows-only.
- [ ] **Cloud storage:** S3/MinIO and Cloudinary adapters are real; the committed demo defaults to local disk because no credentials are committed. The S3 path was tested against `s3rver`.
- [ ] **Microphone on this handset:** on the LineageOS GSI, `AudioRecord` returns status `-38` (“Could not start audio source”) even though the WebView permission bridge grants. The recorder UI and secure context work; the ROM audio source does not. Test on a phone with a working audio HAL before claiming live recording.
- [ ] **Geolocation/PWA install:** require HTTPS or `localhost`; LAN HTTP only satisfies the brief through the embedded Google Map. The app explains the secure-context fallback.
- [ ] **Docker:** Dockerfile/compose/CI exist, but Docker is not installed on this machine, so no local container run is claimed.
- [ ] **Native-only modules:** the original Kotlin app had mock exams, study destinations, an Open Library resource browser, offline lesson downloads and a simulated SSLCommerz sheet. The React build covers the 23 brief items but does not route those modules. If item 24 is one of them, say it is queued; the router/API are ready.
- [ ] **GraphQL UI:** GraphQL Yoga is live at `/graphql`; GraphiQL is disabled under production. Use a POST/curl query for the demo, or the dev server.

### Optional polish

- [ ] Add a live second-client screenshot to the guide instead of the post-only realtime shot.
- [ ] Add a proper app icon/splash to the APK (currently uses the PWA icon).
- [ ] Install Lighthouse and record a score (not available locally).
- [ ] Add a `.dockerignore` and a documented production start command to the README (already partly done).

---

## 5. Evidence pointers

| Path | Contents |
|---|---|
| `docs/showcase/ielts-prep-bd-showcase.pdf` | Final 19-page feature/demo guide |
| `docs/qa/apk/` | APK screenshots (home, community, reading, speaking, lesson, booking, predictor, report, coach, ERD, writing chart) |
| `docs/qa/README.md` | Device + APK results, reproduce commands |
| `docs/qa/device/` | Earlier browser PWA device pass |
| `docs/ERD.pdf` | 14-table, 117-column vector ERD, A3 |
| `docs/specs/01-rubric-matrix.md` | 23-row route/API/demo matrix |
| `docs/specs/10-instructor-brief.md` | Honest deltas (Crystal, cloud, AI, item 24) |
| `android-apk/ielts-prep-bd.apk` | Signed debug APK |
| `android-apk/build.sh` | Gradle-free APK build |
| `scripts/apk-webview-qa.mjs` | APK end-to-end suite |
| `scripts/build-showcase.mjs` | PDF generator |
| `public/audio/` | Campus Housing + Museum Tour recordings |
| `data/ielts.db` | Demo database (seeded; not committed) |

---

## 6. If the demo has to be given cold

1. `npm run dev` (or production start on 8788).
2. Sign in with `demo@ielts.bd / demo1234`.
3. Follow the ten-minute route in the showcase PDF: Home → Community → Practice → Learn → Centers → Progress → Profile → Coach.
4. For realtime, sign in as Nadia in a second browser/phone and comment on the same post.
5. For the APK, connect USB, `adb reverse tcp:8788 tcp:8788`, open the app; the report button saves to Downloads.
6. If asked about Crystal Reports, cloud storage, the mic or item 24, use the exact wording in section 4 and `docs/specs/10-instructor-brief.md`.
