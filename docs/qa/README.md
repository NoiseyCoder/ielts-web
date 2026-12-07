# QA Evidence

## Real Android device

| Field | Value |
|---|---|
| Device | Motorola Moto G7 Power (`ZY323TBDZZ`), LineageOS / Android 15 |
| Browser | Brave 158.0.8127.108 (Chromium) |
| CSS viewport | **360 × 652**, DPR 2 |
| App URL | `http://localhost:3000` over `adb reverse`, and `http://localhost:8788` for the production PWA |
| APK | `bd.ielts.prep`, WebView shell, default `http://192.168.0.230:8788` |

### Results

- All eight primary routes loaded with **0 px horizontal overflow**.
- After the tap-target pass, **0 controls under 44 px** on the primary routes.
- Practice player: reading passage, listening `<audio>`, speaking recorder, no bottom nav.
- Lesson: YouTube iframe present; progress save works.
- Centers: map iframe, detail page, datepicker booking form.
- Predictor on the device: **model loaded**, study-hours slider changed the estimate **6.5 → 7.5**.
- Production build on the device over `localhost`: manifest parsed, `Page.getInstallabilityErrors` returned `[]`, service worker active at scope `/`.
- Bottom-nav clearance: last card bottom 532 px, nav top 576 px at 652 px viewport.

### Screenshots

| File | State |
|---|---|
| `home.png` | Signed-in home, band hero, today card |
| `community.png` | Feed and composer |
| `reading.png` | Timed reading passage + questions |
| `listening.png` | Listening player + questions |
| `centers.png` | Map + center directory |
| `center-booking.png` | Center detail + booking form |
| `progress.png` | Bands, attempts, report card |
| `predictor.png` | TensorFlow.js prediction on device |
| `pwa-home.png` | Production build served as installable PWA |

### Reproduce

```bash
# with the phone connected and USB debugging authorised
adb forward tcp:9222 localabstract:chrome_devtools_remote
adb reverse tcp:3000 tcp:3000
adb reverse tcp:8788 tcp:8788

npm run dev                 # API :8787 + web :3000
npm run qa:device           # eight routes, overflow and target metrics
npm run qa:device:details   # detail screens, ML, production PWA
```

Open `http://localhost:3000` in the phone browser first. Service workers are only available in a secure context, so the PWA check uses `http://localhost:8788` through `adb reverse`; a deployed HTTPS origin works the same way.

## Android APK (WebView shell)

`android-apk/` wraps the same PWA in a minimal native shell (`bd.ielts.prep`). It adds the file picker, microphone/location prompts, cookie-aware downloads and back navigation. The signed debug APK is committed at `android-apk/ielts-prep-bd.apk`.

```bash
cd android-apk && ./build.sh
adb install -r ielts-prep-bd.apk
adb forward tcp:9223 localabstract:webview_devtools_remote_$(adb shell pidof bd.ielts.prep)
node scripts/apk-webview-qa.mjs
```

### Results — 15/15 checks pass

- Demo sign-in, home band card.
- Community post with cover upload, comment, like and rating.
- Second-client comment arrives without reload.
- Reading attempt and band result.
- Listening audio and speaking recorder UI.
- Writing response box.
- Lesson YouTube embed and completion.
- Map, datepicker booking and cancellation.
- TensorFlow predictor changes on-device.
- Progress report saved through the native bridge (`/sdcard/Download/ielts-progress-demo.pdf`, 3.1 KB).
- Native file picker opens (DocumentsUI focused).
- AI coach reply with a truthful provider badge.
- Location control explains the secure-context rule.
- Logout invalidates the session; live username check.
- Session survives an app force-stop after the cookie flush.

Secure mode over USB (`adb reverse tcp:8788` + `--es server_url http://localhost:8788`):

- `window.isSecureContext` true, service worker active at `/`, manifest “IELTS Prep BD”.
- `getUserMedia` and `MediaRecorder` available.
- Actual capture reaches `AudioRecord`, which this LineageOS GSI rejects with status `-38` (“Could not start audio source”). The permission bridge is correct; the ROM audio source is not. Do not claim the app fails on a working handset.
- Geolocation reaches the API on a secure origin (a fix depends on the phone's GPS).

The last full 15/15 APK run was captured at `docs/qa/apk/` before the listening/writing content fixes; those two fixes were verified in Chromium at 360 and 390 px. Run the script above to refresh the device pass when the phone reconnects.

## S3 upload path

The S3 adapter was exercised against an S3-compatible `s3rver` instance on `127.0.0.1:4568`:

- `POST /api/uploads` returned `provider: "s3"`.
- The object was stored in the bucket and the returned URL returned **HTTP 200**.
- The demo database was not modified; the test used `DATABASE_PATH=/tmp/s3test.db` on port 8789.

The shipped default remains local disk so the app runs without credentials. Set `S3_*` or `CLOUDINARY_*` to use cloud storage in the demo.

## Browser automation

`npm run smoke`, `npm run smoke:realtime`, `npm run smoke:rubric` and `npm run check:pwa` cover the same features headlessly at 390 px. Device evidence is the authoritative mobile pass.
