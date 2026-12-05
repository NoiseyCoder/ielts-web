# Audit — bugs found (2026-12-05)

Scope: Android Compose app (`app/src/main/java/com/example`) and React/Vite port (`src/`).
Method: static reading + `npm run build` (passes) + endpoint probes. Android not compiled here (no JDK on this machine).

## A. Android — Google auth

**A1. Silent Google sign-in can never work (logic bug).**
`AuthRepository.attemptAutoSignIn()` sets both:
```kotlin
.setFilterByAuthorizedAccounts(true)
.setAutoSelectEnabled(true)
```
The Credentials API rejects this pair with `IllegalArgumentException` (auto-select requires
`filterByAuthorizedAccounts = false`). The generic `catch (e: Exception)` swallows it and returns
`Result.success(null)`, so the app silently drops to phone auth on every cold start.
`data/repository/AuthRepository.kt:133-137, 156-159`

**A2. Google sign-in likely fails with `ApiException: 10` on a fresh build.**
`app/google-services.json` registers package `com.example` with certificate hash
`9743a5566f20e283e315bff7b313f65acc8aeefd` (an AI-Studio key). The debug signing config points at
`${rootDir}/debug.keystore`, which does not exist in the repo. A locally generated debug key has a
different SHA-1, so Firebase rejects the Google ID token (`DEVELOPER_ERROR`).
`app/build.gradle.kts:35-40`, `app/google-services.json`

**A3. Missing keystores break builds.**
`assembleDebug` needs `${rootDir}/debug.keystore`; `assembleRelease` needs `${rootDir}/my-upload-key.jks`.
Neither exists. `app/build.gradle.kts:27-40`

**A4. Hard dependency on an AI-Studio Firebase project.**
Project `gen-lang-client-0182400075`, Firestore DB `ai-studio-android-ieltspre-...`.
If that project is deleted/quota-limited, auth, Firestore, Storage and Firebase AI all fail together.
`app/src/main/res/values/firebase_applet_config.xml`, `app/google-services.json`

## B. Android — external links & maps

**B1. `geo:` handoff fails silently (root cause of "links don't work").**
Every map button builds `geo:lat,lng?q=...` and wraps `startActivity` in
`runCatching { }` with no fallback and no `resolveActivity` check. No `<queries>` element in the
manifest. On devices/emulators without a `geo:` handler the tap does nothing — no error, no browser.
Three duplicate copies:
- `ui/center/OsmMapWebView.kt:200-206`
- `ui/center/OsmMapWebView.kt:340-346`
- `ui/center/PartnerMapboxMap.kt:513-519`

Fix: Google Maps URLs API (no key, opens app or browser):
`https://www.google.com/maps/search/?api=1&query=<lat>,<lng>`
`https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>&travelmode=driving`

**B2. Unguarded external link can crash.**
`Intent(ACTION_VIEW, "https://www.ieltsidpindia.com")` then `startActivity` outside `runCatching`
→ `ActivityNotFoundException` on devices with no browser. Also wrong region for a BD app.
`ui/center/CenterLocatorScreen.kt:248`

**B3. Video lessons depend on dead/rate-limited third parties.**
Piped instances `pipedapi.kavin.rocks` / `pipedapi.adminforge.de` are the primary source; when they
fail the code loads a raw YouTube iframe into a `WebView` with a default `WebViewClient` and no
`onReceivedError`, which typically shows "Video unavailable / Error 153" or a blank frame.
`data/api/KeyFreeYouTubeService.kt:18-19`, `ui/lessons/VideoLessonPlayerScreen.kt:404-420`

**B4. Open Library resource cards are inert.** `IeltsBookCard(book, modifier)` has no
click/onClick and no URL, so none of the fetched book results can be opened. The screen renders
search results that lead nowhere. `ui/resources/IeltsResourceLibraryScreen.kt:563-590`

**B5. Mapbox public token is committed unrestricted** (`pk.eyJ1IjoiYWVuaXgtaWZ0eSIs...`).
`app/src/main/res/values/mapbox_config.xml`

**B6. Storage "open file" links are also silent no-ops** when the download URL is stale.
`ui/vault/StudyVaultScreen.kt:539-542`

## C. React web port — mostly a mock

**C1. Google sign-in is fake.** 600 ms timeout, then `onAuthenticated('student@gmail.com')`.
No Google Identity Services, no token, no backend. `components/PhoneAuthScreen.tsx:46-52`

**C2. OTP is fake.** Any 6 digits pass; demo autofill `123456`.
`components/OtpVerificationScreen.tsx:53-60`

**C3. AI examiner is fake.** Word-count heuristics + `setTimeout(1500)`; speaking "pronunciation
analysis" is canned. `services/aiEvaluation.ts:18-60`

**C4. There is no map at all.** Zero `<iframe>`, `<a>`, `window.open`, or geo link in `src/`.
The README advertises a center-locator map. `components/CenterLocatorScreen.tsx`, `CenterDetailScreen.tsx`

**C5. "Video lessons" are Google sample MP4s**, not IELTS content
(`commondatastorage.googleapis.com/gtv-videos-bucket`). `data/mockData.ts:373-423`

**C6. SSLCommerz payment sheet is simulated**; bookings are localStorage only.
`components/SslCommerzPaymentSheet.tsx`

**C7. Auth token is never written.** `AUTH_TOKEN` is read/cleared but never set; session state is
just `profile.phone`. `services/storage.ts:16, 60-62`

## Fixes applied (2026-12-05)

- **A1/A2** — Credential Manager option pair corrected; `GoogleAuthErrors` maps
  `ApiException(10)` and the hidden `UNREGISTERED_ON_API_CONSOLE` reauth message
  (which GMS reports as a *cancellation*) to an actionable SHA-1 message.
- **A3** — debug signing now uses AGP's generated keystore; release signing is
  conditional on a real upload key.
- **A4** — App Check debug/Play-Integrity providers initialized at startup.
- **B1/B2** — all `geo:` handoffs replaced with Google Maps URLs + fallbacks;
  manifest `<queries>` added; IDP and vault links guarded.
- **B3** — YouTube lessons now play in-app via the mobile watch page; the Code 152
  embed remains as a fallback (`docs/audit/VIDEO-PLAYBACK.md`).
- **B4** — Open Library cards are clickable.
- **T1** — Firestore emulator tests skip cleanly when the emulator is not running.

## Build/tooling facts
- `npm run build` passes (tsc strict + vite, 390 kB JS / 108 kB gzip).
- No JDK/`keytool` installed → Android compile cannot be verified locally yet.
- Gradle wrapper 9.3.1, AGP 9.1.1, Kotlin 2.2.10, `compileSdk 36`, `minSdk 24`.
- Application id is `com.example` (not publishable).
