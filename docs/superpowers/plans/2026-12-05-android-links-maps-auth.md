# Android Links, Maps & Google Auth — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use `- [ ]` checkboxes.

**Goal:** Make every external link in the Android app open something, route map actions through the keyless Google Maps URLs API, and repair Google Sign-In + App Check so they work on a locally built APK.

**Architecture:** A single `ExternalUrls` value builder (pure, unit-tested) plus `Context` extensions that never swallow failures. Call sites are replaced mechanically. Auth is fixed in place (one illegal option pair + error mapping). App Check is initialized at startup with debug/Play-Integrity providers. Signing becomes reproducible.

**Tech Stack:** Kotlin 2.2, Jetpack Compose, Credential Manager 1.5, Firebase BOM 34.15, Gradle 9.3.1 + AGP 9.1.1, JUnit 4.

**Spec:** `docs/superpowers/specs/2026-12-05-android-links-maps-auth-design.md`

## Global Constraints

- Do not add a maps SDK, API key, billing account, or JavaScript framework.
- Do not migrate off Firebase or Gemini.
- Every `startActivity` must be guarded; no empty `runCatching {}`.
- Google Maps URLs use `api=1` exactly as written in the spec.
- `applicationId` stays `com.example` this round.
- No secrets in new files; remove the committed Mapbox token from use.
- Kotlin files keep the existing 2-space indent and trailing-comma style.

## Review Focus

1. A device with **no Maps app and no browser** — tap must not crash and must not be silent.
2. Coordinates at **0,0 or negative** — URL must not be dropped by a truthiness check.
3. A **stale Firebase Storage URL** — tap must report failure, not hang.
4. A **YouTube URL inside the WebView** — external hosts must leave the WebView, YouTube must stay in it.
5. **First install, no prior Google account** — silent sign-in must fall through to the interactive sheet, not error.
6. **Debug build with unregistered SHA-1** — error text must name the cause.

---

### Task 1: Reproducible build

**Files:**
- Modify: `app/build.gradle.kts:27-51`

**Interfaces:**
- Produces: a debug APK signed by AGP's auto-generated `~/.android/debug.keystore`; release builds unsigned when no upload key exists.

- [ ] **Step 1: Remove the project-local debug signing config**

Delete the `debugConfig` signing block and change the debug build type to:
```kotlin
debug { }
```

- [ ] **Step 2: Make release signing conditional**

```kotlin
val uploadKey = file(System.getenv("KEYSTORE_PATH") ?: "${rootDir}/my-upload-key.jks")
val hasUploadKey = uploadKey.exists() && !System.getenv("STORE_PASSWORD").isNullOrBlank()
```
Keep the `release` signing config creation, but inside it only set `storeFile`/passwords when `hasUploadKey`. Set `signingConfig = if (hasUploadKey) signingConfigs.getByName("release") else null` in the `release` build type.

- [ ] **Step 3: Verify baseline build**

Run with a JDK 21 `JAVA_HOME`:
```
./gradlew :app:assembleDebug --no-daemon
```
Expected: `BUILD SUCCESSFUL`, APK at `app/build/outputs/apk/debug/app-debug.apk`.

- [ ] **Step 4: Record the debug SHA-1**

```
keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android | grep SHA1
```
Write the value into `docs/audit/DEBUG_SHA1.txt` (no other secrets).

---

### Task 2: URL builders + tests

**Files:**
- Create: `app/src/main/java/com/example/ui/util/ExternalUrls.kt`
- Test: `app/src/test/java/com/example/ui/util/ExternalUrlsTest.kt`

**Interfaces:**
- Produces:
  - `ExternalUrls.googleMapsPlace(lat: Double, lng: Double, label: String?): String`
  - `ExternalUrls.googleMapsDirections(lat: Double, lng: Double): String`
  - `ExternalUrls.googleMapsSearch(query: String): String`
  - `ExternalUrls.openLibraryWork(key: String): String`

- [ ] **Step 1: Write the failing tests**

```kotlin
class ExternalUrlsTest {
  @Test fun `place url uses the api=1 contract`() {
    assertEquals(
      "https://www.google.com/maps/search/?api=1&query=23.7461,90.3742",
      ExternalUrls.googleMapsPlace(23.7461, 90.3742, "Dhanmondi Center")
    )
  }
  @Test fun `directions url requests driving`() {
    assertEquals(
      "https://www.google.com/maps/dir/?api=1&destination=23.7461,90.3742&travelmode=driving",
      ExternalUrls.googleMapsDirections(23.7461, 90.3742)
    )
  }
  @Test fun `search encodes spaces and ampersands`() {
    assertEquals(
      "https://www.google.com/maps/search/?api=1&query=IELTS%20center%20Dhaka%20%26%20Sylhet",
      ExternalUrls.googleMapsSearch("IELTS center Dhaka & Sylhet")
    )
  }
  @Test fun `negative and zero coordinates survive`() {
    assertEquals(
      "https://www.google.com/maps/search/?api=1&query=0.0,0.0",
      ExternalUrls.googleMapsPlace(0.0, 0.0, null)
    )
  }
  @Test fun `open library key is normalised`() {
    assertEquals("https://openlibrary.org/works/OL1W", ExternalUrls.openLibraryWork("/works/OL1W"))
    assertEquals("https://openlibrary.org/works/OL1W", ExternalUrls.openLibraryWork("works/OL1W"))
  }
}
```

- [ ] **Step 2: Run tests, expect failure**

`./gradlew :app:testDebugUnitTest --tests 'com.example.ui.util.ExternalUrlsTest'`

- [ ] **Step 3: Implement**

Use `java.net.URLEncoder.encode(value, "UTF-8").replace("+", "%20")` for the query. Serialize coordinates with `BigDecimal.valueOf(lat).toPlainString()` so `23.7461` never becomes `23.746100000000002`. Label is accepted but not appended to the `api=1` URL.

- [ ] **Step 4: Run tests, expect 5 passing**

- [ ] **Step 5: Commit** (skip if no git; otherwise `git add` + commit)

---

### Task 3: External intents + manifest visibility

**Files:**
- Create: `app/src/main/java/com/example/ui/util/ExternalIntents.kt`
- Modify: `app/src/main/AndroidManifest.xml` (before `<application>`)

**Interfaces:**
- Consumes: `ExternalUrls` from Task 2.
- Produces:
  - `fun Context.openExternal(url: String): Boolean`
  - `fun Context.openInGoogleMaps(lat: Double, lng: Double, label: String?, directions: Boolean = false): Boolean`

- [ ] **Step 1: Add `<queries>`**

```xml
<queries>
  <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="https" /></intent>
  <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="http" /></intent>
  <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="geo" /></intent>
  <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="mailto" /></intent>
  <intent><action android:name="android.intent.action.DIAL" /><data android:scheme="tel" /></intent>
  <package android:name="com.google.android.apps.maps" />
</queries>
```

- [ ] **Step 2: Implement the extensions**

`openExternal`: build `Intent(ACTION_VIEW, Uri.parse(url))`, add `FLAG_ACTIVITY_NEW_TASK`, `runCatching` around `startActivity`; on failure `Toast.makeText(this, "No app can open this link", LENGTH_LONG)` and return `false`. Validate the scheme is `http`/`https` before launching.

`openInGoogleMaps`: try the Google Maps URL from `ExternalUrls`; if it returns false, try `geo:<lat>,<lng>?q=<lat>,<lng>(<encoded label>)`; if that also fails, toast the URL.

- [ ] **Step 3: Compile**

`./gradlew :app:compileDebugKotlin` → `BUILD SUCCESSFUL`.

---

### Task 4: Replace map + official-link call sites

**Files:**
- Modify: `app/src/main/java/com/example/ui/center/OsmMapWebView.kt:200-206, 340-346`
- Modify: `app/src/main/java/com/example/ui/center/PartnerMapboxMap.kt:513-519`
- Modify: `app/src/main/java/com/example/ui/center/CenterLocatorScreen.kt:246-250`

- [ ] **Step 1: Replace both `geo:` blocks in `OsmMapWebView` with `context.openInGoogleMaps(center.latitude, center.longitude, center.name)`; for the detail row use `directions = true`.**
- [ ] **Step 2: Do the same in `PartnerMapboxMap.openDirectionsUri`.**
- [ ] **Step 3: Replace the IDP block with `context.openExternal("https://ielts.idp.com/bangladesh")` and remove the unused `Intent`/`Uri` imports if they become unused.**
- [ ] **Step 4: `grep -rn "geo:" app/src/main/java` returns nothing; `grep -rn "runCatching { context.startActivity" ...` returns nothing.**
- [ ] **Step 5: Compile.**

---

### Task 5: Books and vault links

**Files:**
- Modify: `app/src/main/java/com/example/ui/resources/IeltsResourceLibraryScreen.kt` (`IeltsBookCard`, call site ~line 480)
- Modify: `app/src/main/java/com/example/ui/vault/StudyVaultScreen.kt:539-542`

- [ ] **Step 1: Add `onClick: () -> Unit` to `IeltsBookCard` and `.clickable(onClick = onClick)` on the `Card`.**
- [ ] **Step 2: At the call site pass `onClick = { context.openExternal(ExternalUrls.openLibraryWork(book.key)) }`, obtaining `val context = LocalContext.current` in the list item composable.**
- [ ] **Step 3: Replace the vault `runCatching { startActivity(...) }` with `context.openExternal(item.downloadUrl)`.**
- [ ] **Step 4: Compile.**

---

### Task 6: Video player has no dead ends

**Files:**
- Modify: `app/src/main/java/com/example/ui/lessons/VideoLessonPlayerScreen.kt:371-420, 690-710`

- [ ] **Step 1: Replace the default `WebViewClient()` with an object that:**
  - `onReceivedError` sets a Compose `var webViewFailed by remember { mutableStateOf(false) }` to `true`.
  - `shouldOverrideUrlLoading` returns `false` when host ends with `youtube.com`/`youtube-nocookie.com`; otherwise calls `view.context.openExternal(url.toString())` and returns `true`.
- [ ] **Step 2: When `webViewFailed`, overlay "Couldn't load the embedded player" plus a button `Watch on YouTube` calling `context.openExternal("https://www.youtube.com/watch?v=$id")`, and a `Retry` that reloads.**
- [ ] **Step 3: Route the existing external "open in YouTube" buttons through `openExternal`.**
- [ ] **Step 4: Compile.**

---

### Task 7: Google Sign-In

**Files:**
- Modify: `app/src/main/java/com/example/data/repository/AuthRepository.kt:124-197`
- Create: `app/src/main/java/com/example/data/repository/GoogleAuthErrors.kt`
- Modify: `app/src/main/java/com/example/ui/auth/AuthViewModel.kt:70-100`

**Interfaces:**
- Produces: `GoogleAuthErrors.describe(error: Throwable): String`

- [ ] **Step 1: Fix the option pair** — in `attemptAutoSignIn`, `setFilterByAuthorizedAccounts(false)` and keep `setAutoSelectEnabled(true)`. In the `GetCredentialCancellationException`/`NoCredential` path return `Result.success(null)` (expected, silent). In every other failure return `Result.failure(e)`.
- [ ] **Step 2: Add `GoogleAuthErrors`** mapping: `ApiException` with status 10 → "Google Sign-In is misconfigured for this build: register this build's SHA-1 in Firebase and download google-services.json again."; `TYPE_GET_CREDENTIAL_UNSUPPORTED` → "Update Google Play services to use Google Sign-In."; `TYPE_GET_CREDENTIAL_PROVIDER_CONFIGURATION_ISSUE` → the SHA-1 message; otherwise `error.localizedMessage`.
- [ ] **Step 3: Use `describe` in the interactive failure branch and in `AuthViewModel` instead of `e.localizedMessage`.**
- [ ] **Step 4: Ensure `PhoneAuthScreen` renders `uiState.errorMessage` inline (it already has an error slot; verify it is wired).**
- [ ] **Step 5: Unit-test `describe` with `ApiException(10, "x")` and a generic exception** in `GoogleAuthErrorsTest`.

---

### Task 8: App Check + Mapbox removal

**Files:**
- Modify: `gradle/libs.versions.toml` (add `firebase-appcheck-debug`, `firebase-appcheck-playintegrity`; remove `firebase-appcheck-recaptcha`)
- Modify: `app/build.gradle.kts:116` dependency line
- Modify: `app/src/main/java/com/example/MainActivity.kt`
- Modify: `app/src/main/res/values/mapbox_config.xml`

- [ ] **Step 1: Swap the dependency.** `implementation(libs.firebase.appcheck.debug)` and `implementation(libs.firebase.appcheck.playintegrity)`.
- [ ] **Step 2: Initialize App Check before `setContent`,** debug → `DebugAppCheckProviderFactory.getInstance()`, release → `PlayIntegrityAppCheckProviderFactory.getInstance()`, via `Firebase.appCheck.installAppCheckProviderFactory(...)`.
- [ ] **Step 3: Set `mapbox_access_token` to the empty string** so `PartnerCentersMapboxMap` renders `PartnerCentersOsmMap` and geocoding falls back to Nominatim. Leave a comment: token rotation required because the old value is public.
- [ ] **Step 4: Compile.**

---

### Task 9: Provisioning wizard + final verification

**Files:**
- Create: `scripts/setup-firebase.sh` (interactive, prints steps, validates `app/google-services.json` package and SHA-1 via `keytool`)
- Create: `docs/audit/DEVICE-TEST-MATRIX.md`

- [ ] **Step 1: Wizard** prints: SHA-1/SHA-256 of `~/.android/debug.keystore`, the console path to register it, the providers to enable (Google, Phone, App Check debug token), how to get the debug App Check token from logcat (`adb logcat | grep DebugAppCheckProvider`), and how to add a test phone number.
- [ ] **Step 2: Full gate** — with JDK 21:
```
./gradlew :app:assembleDebug :app:testDebugUnitTest --no-daemon
```
Expected: `BUILD SUCCESSFUL`, all tests pass.
- [ ] **Step 3: Static checks** — `grep -rn "geo:" app/src/main/java` empty; `grep -rn "runCatching.*startActivity" app/src/main/java` empty; `grep -c "<queries>" app/src/main/AndroidManifest.xml` = 1.
- [ ] **Step 4: Manual matrix** documented in `DEVICE-TEST-MATRIX.md` for a device/emulator run by the user.
- [ ] **Step 5: Report** — list files changed, build output, tests, and the one human step.

---

## Execution topology

| Head | Owns | Workers |
|---|---|---|
| H1 Build | Task 1 | W1 gradle/JDK baseline |
| H2 Links | Tasks 2–6 | W2 URL builders+tests, W3 map sites, W4 books/vault/video |
| H3 Auth/AI | Tasks 7–8 | W5 Credential Manager, W6 App Check |
| H4 Verify | Task 9 gate | independent reviewer; green build + tests are the only pass signal |

Round 1: H1 baseline, H2 and H3 write code in parallel (no gradle).
Round 2: H0 runs the single verification build, routes failures back to the owning head.
Round 3: H4 review, then H0 closes.
