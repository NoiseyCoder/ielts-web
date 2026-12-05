# Audit state

Task: inspect project carefully for bugs, broken embedded links, Google Maps URL handoff, Google-backed authentication; create plan using context-saving skills/tools.
Scope: Android Compose app (`app/`) is the shipping target. React port untouched this round.
Method: lean-context selective reads, static evidence, one Gradle verification gate.
Constraints: no local device; no paid subagent models (insufficient credits); Java at `/home/anax/tools/jdk-17.0.21.1+2`; Android SDK at `/home/anax/Android/Sdk`; SDK path must be exported or written to `local.properties`.

## Delivered

- `docs/audit/FINDINGS.md` — 7 Android + 7 web defects with file:line evidence.
- `docs/superpowers/specs/2026-12-05-android-links-maps-auth-design.md` — approved design.
- `docs/superpowers/plans/2026-12-05-android-links-maps-auth.md` — 9-task plan.
- `scripts/setup-firebase.sh` — 8-stage human provisioning wizard (syntax-checked).
- `docs/audit/DEVICE-TEST-MATRIX.md` — 15-row manual QA matrix.
- `.github/workflows/android-ci.yml` — uses `./gradlew` instead of a runner-global Gradle.

## Code changes applied

- H2: `ui/util/ExternalUrls.kt`, `ui/util/ExternalIntents.kt`, `ExternalUrlsTest.kt`, `<queries>` manifest block, map call sites, book cards, vault links, video WebView error state.
- H3: Credential Manager option fix + `GoogleAuthErrors`, `AuthViewModel` wiring, App Check debug/Play-Integrity init, Mapbox token emptied.
- H0: debug signing via AGP default keystore, conditional release signing.

## Gate

`./gradlew :app:assembleDebug :app:testDebugUnitTest` on JDK 21:
**BUILD SUCCESSFUL, 20 tests pass** (10 Firestore emulator tests skip cleanly when the emulator is absent).

## On-device verification (ZY323TBDZZ, Android 15)

- Google Maps place + driving-directions URLs open Google Maps at the exact coordinates.
- Official IDP link opens the browser.
- Open Library book card opens `openlibrary.org/works/...`.
- Google button opens the real account picker; the unregistered SHA-1 is now reported with an actionable message instead of silence.
- YouTube lessons play **inside the app** via the mobile watch page (VP9 decoder + captions confirmed); embed and external handoff remain as fallbacks.
- See `docs/audit/DEVICE-TEST-MATRIX.md` for the full result table and `docs/audit/VIDEO-PLAYBACK.md` for the video decision record.

## Next

1. Human: register the debug SHA-1 in Firebase (`scripts/setup-firebase.sh`), re-download `google-services.json`, rebuild.
2. Then verify rows 12–14 (phone OTP, AI grading, App Check).
