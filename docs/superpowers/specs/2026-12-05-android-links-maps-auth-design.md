# Design — Android links, maps, Google auth repair

Date: 2026-12-05
Status: awaiting approval
Target: `app/` (Kotlin + Jetpack Compose). React port untouched for now.

## Intent

The shipping target is the Android app. Three user-visible failures:

1. Tapping a map/directions/book/official-site link does nothing.
2. The app has coordinates but no reliable "open in Google Maps" behaviour.
3. Google sign-in never completes, so phone OTP is the only working path.

Plus the build cannot be reproduced: both signing configs point at keystores that
do not exist, and the Firebase project's registered SHA-1 belongs to a machine we
do not have.

## Goals

- Every external link has a visible, working outcome. No silent `runCatching`.
- "Open in Google Maps" uses the keyless Google Maps URLs API.
- Google Sign-In works on a locally built debug APK after one human provisioning step.
- `./gradlew :app:assembleDebug` succeeds from a clean checkout.
- AI grading keeps Gemini but stops failing on missing App Check.
- No new UI framework, no backend, no new language runtime.

## Non-goals

- Rewriting in Rust/C++/JS. The app is Kotlin; a rewrite is slower, not faster.
- Migrating off Firebase/Firestore. (Explicitly deferred: "fastest option".)
- Replacing Gemini. (Explicitly chosen.)
- Fixing the React port. It stays buildable but out of scope this round.
- Publishing to Play Store (application id stays `com.example` for now).

## Anti-goals

- Shipping a release APK signed with a debug key.
- Hiding failures behind toasts that say "Something went wrong".
- Adding a maps SDK, API key, or billing dependency.

## Approaches considered

| Approach | Why not |
|---|---|
| Wrap the React app (Capacitor/TWA) | Google Identity Services blocks WebViews; would need a native bridge plus a backend session. Slower than fixing the native app, and loses the 33k lines of existing features. |
| Full de-Google (Supabase + self-hosted AI) | Weeks of migration, new hosting, and the user chose Gemini. Not fastest. |
| **Repair the native Android app** | **Chosen.** All features already exist; the failures are a handful of localized bugs plus provisioning. |

## Design

### 1. One external-link gateway — `ui/util/ExternalIntents.kt`

Pure URL builders (unit-testable, no Android deps):

```kotlin
object ExternalUrls {
  fun googleMapsPlace(lat: Double, lng: Double, label: String?): String
  fun googleMapsDirections(lat: Double, lng: Double): String
  fun googleMapsSearch(query: String): String
  fun openLibraryWork(key: String): String   // key = "/works/OL...W"
}
```

Android side:

```kotlin
fun Context.openExternal(url: String, fallbackMessage: String = "No app can open this link"): Boolean
fun Context.openInGoogleMaps(lat: Double, lng: Double, label: String?, directions: Boolean = false): Boolean
```

Behaviour: `ACTION_VIEW` → if `ActivityNotFoundException`, try the alternate scheme
(`geo:` for maps) → if that fails, `Toast` with the URL and log. Never silent.

URL contract (official, keyless):
- Place: `https://www.google.com/maps/search/?api=1&query=<lat>,<lng>`
- Directions: `https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>&travelmode=driving`
- Query: `https://www.google.com/maps/search/?api=1&query=<url-encoded>`

A label is appended as `(<label>)` only for the legacy `?q=` form; the `api=1`
form stays coordinate-only so it always resolves.

### 2. Manifest visibility

Add a `<queries>` block for `https`, `http`, `geo`, `mailto`, `tel` and the Maps
package. Needed for `resolveActivity` and for OEMs that gate implicit intents.

### 3. Call-site replacements

| File | Change |
|---|---|
| `ui/center/OsmMapWebView.kt` (2 sites) | `geo:` + silent catch → `openInGoogleMaps` |
| `ui/center/PartnerMapboxMap.kt` | same |
| `ui/center/CenterLocatorScreen.kt` | guard the IDP link; point at `https://ielts.idp.com/bangladesh` |
| `ui/vault/StudyVaultScreen.kt` | `openExternal(downloadUrl)` with a failure toast |
| `ui/resources/IeltsResourceLibraryScreen.kt` | make `IeltsBookCard` clickable → `openLibraryWork(book.key)` |
| `ui/lessons/VideoLessonPlayerScreen.kt` | external YouTube open + `onReceivedError` + `shouldOverrideUrlLoading` |

### 4. Google auth

- Fix the illegal option pair: `filterByAuthorizedAccounts(false)` +
  `autoSelectEnabled(true)` for the silent attempt.
- Map `GetCredentialException` / `ApiException` codes to actionable text
  (notably `10 DEVELOPER_ERROR` → "SHA-1 not registered for this build").
- Surface the failure on `PhoneAuthScreen` instead of swallowing it.
- Keep phone OTP as fallback.

### 5. App Check (needed by Firebase AI Logic)

- Add `firebase-appcheck-debug` + `firebase-appcheck-playintegrity`.
- `MainActivity`: debug builds use the debug provider, release uses Play Integrity.
- The human registers the debug token (printed in logcat) in the console.

### 6. Build reproducibility

- Generate `debug.keystore` (alias `androiddebugkey`, store/key password `android`).
- Release signing becomes conditional: if `${rootDir}/my-upload-key.jks` or the env
  vars are absent, the release variant builds unsigned instead of failing.
- Stop committing the Mapbox public token; the inline map becomes OpenStreetMap
  only (already implemented, keyless). This removes a dependency rather than adding one.

### 7. Human provisioning (wizard)

A `scripts/setup-firebase.sh` wizard produces the exact console steps only a human
can do: register the debug SHA-1/SHA-256, download `google-services.json`, enable
Google + Phone providers, enable AI Logic, register App Check, add a test phone
number so OTP works without SMS billing.

## Execution topology

Heads own decisions; workers execute; the coordinator loops until the build is green.

```
H0 Coordinator (this session)
├── H1 Build & Provisioning  → W1 JDK/gradle baseline, W2 keystore + wizard
├── H2 Links & Maps          → W3 ExternalIntents + tests, W4 call sites + manifest
└── H3 Auth & AI             → W5 Credential Manager fix, W6 App Check init
        ↓
H4 Verification (independent) → compile + unit tests + diff review
        ↓
H0 integrates, re-runs the failing gate, loops back to the owning head
```

Loop rule: a head may not declare done; only H4's green build + tests close a round.
Round 2 only touches what H4 rejects.

## Verification

- `./gradlew :app:assembleDebug` green.
- `:app:testDebugUnitTest` green, including new URL-builder tests.
- `aapt dump badging` shows the `<queries>` block.
- Manual matrix (documented, device/emulator): map button → Maps app or browser;
  book card → openlibrary.org; IDP link → browser; Google button → account sheet;
  wrong-SHA build → readable error, not silence.
- No `runCatching {}` left around `startActivity`.

## What's left to the builder

- Exact Compose layout of any new error surface (snackbar vs inline text).
- Whether to delete `PartnerMapboxMap.kt` now or leave it dormant.
- Test naming and package placement.
