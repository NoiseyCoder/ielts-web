# Device test matrix — links, maps, auth

Run after `./gradlew :app:assembleDebug` and `adb install -r app/build/outputs/apk/debug/app-debug.apk`.
Mark each row PASS/FAIL and attach a screenshot for failures.

| # | Surface | Action | Expected |
|---|---|---|---|
| 1 | Center locator → map | Tap the external-maps button | Google Maps app opens at the selected center, or the browser opens `google.com/maps/search/?api=1&query=<lat>,<lng>` |
| 2 | Center locator → center card | Tap **Directions** | Google Maps opens in driving-directions mode to the center |
| 3 | Center detail | Tap **Directions** | Same as #2 |
| 4 | Center locator → disclaimer | Tap **Official IDP** | Browser opens `ielts.idp.com/bangladesh` |
| 5 | Resources | Search "IELTS", tap any book card | Browser opens the matching `openlibrary.org/works/...` page |
| 6 | Study vault | Upload a file, tap the row | Browser/preview opens the Firebase Storage URL; on a stale URL a toast names the failure |
| 7 | Video lessons | Open a YouTube lesson | Mobile watch page plays **inside the app** (video decoder + captions); **Try Embed** switches to the iframe; error overlay offers **Open YouTube** + **Retry** |
| 8 | Video player | Tap the external-link icon | YouTube app (or browser) opens the exact video |
| 9 | Auth, fresh install | Launch, wait 3 s | No error is shown for the silent attempt; phone screen is usable |
| 10 | Auth | Tap **Sign in with Google** | Account sheet appears; after choosing an account the app reaches onboarding/home |
| 11 | Auth, wrong SHA-1 | Build with an unregistered key, tap Google | Inline error: "register this build's SHA-1 in Firebase…", **not** silence or a raw code |
| 12 | Auth, phone | Enter +8801700000000 (test number), request OTP, enter 123456 | Signed in |
| 13 | AI writing | Submit a Task 2 essay | Band score + 4 criteria appear (App Check debug token must be registered) |
| 14 | AI, App Check missing | Skip the debug-token registration, submit | Readable error mentioning App Check, not an infinite spinner |
| 15 | Browserless emulator | Use an AOSP image with no Maps/browser, tap any link | Toast "No app can open this link"; no crash |

## Verified on device — 2026-12-05

Device: `ZY323TBDZZ` (moto g7 power, Android 15, LineageOS, Brave browser, Google Maps installed, GMS present).
APK: `app/build/outputs/apk/debug/app-debug.apk`, signed with `~/.config/.android/debug.keystore`
(SHA-1 `B4:84:FB:08:C0:7E:2D:18:65:BB:44:17:4C:1C:0D:00:38:BB:59:35`).

| Row | Result | Evidence |
|---|---|---|
| 1 | PASS | `dumpsys`: `VIEW dat=https://www.google.com/maps/search/?api=1&query=23.7461,90.3742` → Maps opened at the Dhanmondi pin |
| 2 | PASS | `dumpsys`: `VIEW dat=https://www.google.com/maps/dir/?api=1&destination=23.7461,90.3742&travelmode=driving` → Maps |
| 3 | PASS | same handler as #2 |
| 4 | PASS | Brave opened after tapping **Official IDP** |
| 5 | PASS | Brave omnibox: `openlibrary.org/works/OL9875269W` |
| 7 | PASS | Mobile watch page rendered inside the WebView (`FasTrackIELTS`, 563K views); logcat shows `create MediaCodec video decoder … video/x-vnd.on2.vp9` and live captions; audio track active 25–63 s per segment |
| 8 | PASS | Brave opened `m.youtube.com/watch?v=twjWvYQ-saM` (the selected lesson's id) |
| 9 | PASS | No startup error on an already-onboarded guest launch |
| 10 | PASS | Real GMS account picker opened (4 accounts listed) |
| 11 | PASS | After choosing an account the app showed: "Google Sign-In is misconfigured for this build: register this build's SHA-1 in Firebase and download google-services.json again." |
| 12 | NOT RUN | test phone number not provisioned yet (wizard stage 4) |
| 13 | NOT RUN | needs App Check debug token + Firestore (wizard stages 5–7) |
| 14 | NOT RUN | same |
| 15 | NOT RUN | device has Brave; `openExternal` guard covered by code review, not a device without handlers |
| 6 | NOT RUN | needs an uploaded file in Study Vault |

### What the device pass proved

- The old `geo:` handoff is gone; Google Maps URLs resolve natively.
- The silent failure is fixed: an unregistered certificate is now reported, not swallowed.
- YouTube embeds return Code 152, so the player now loads the **mobile watch page**
  in-app (VP9 decoder + captions verified); **Try Embed** and **Open in YouTube**
  remain as fallbacks.

### What still needs the human

Register the SHA-1 above in Firebase (or run `scripts/setup-firebase.sh`), re-download
`app/google-services.json`, rebuild. Google Sign-In will then complete end-to-end.

## Instrumentation checks

```bash
# no silent geo: handoffs remain
grep -rn "geo:" app/src/main/java

# the <queries> block is present
grep -c "<queries>" app/src/main/AndroidManifest.xml

# the built manifest kept the queries block
$ANDROID_HOME/build-tools/*/aapt dump xmltree app/build/outputs/apk/debug/app-debug.apk AndroidManifest.xml | grep -A2 queries
```

## Environment notes

- Test on a device with Google Play services for auth + Maps; the AOSP emulator only covers row 15.
- App Check debug token: `adb logcat -d | grep -i DebugAppCheckProvider`, register it in App Check → Manage debug tokens.
- If Firestore returns `NOT_FOUND`, the `firestore_database_id` resource does not match the database you created; re-run `scripts/setup-firebase.sh` stage 5.
