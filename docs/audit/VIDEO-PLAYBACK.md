# In-app YouTube playback — decision record

Date: 2026-12-05
Status: implemented, verified on device

## Problem

The lesson player rendered YouTube's iframe embed in a `WebView`. On the test device
(moto g7 power, Android 15) the embed returned **player error 152** ("configuration
error"): YouTube checks the page origin and referer, and a `WebView` document loaded
from `data:`/`loadDataWithBaseURL` cannot satisfy both. The app then showed the
fallback overlay and the user had to leave the app.

## Options evaluated (all free)

| Option | Result |
|---|---|
| Piped stream API | **Blocked.** `api.piped.private.coffee` returns 500 with `SignInConfirmNotBotException` — YouTube blocks the proxy's datacenter IP. `kavin.rocks` 525, `adminforge` 410. |
| Invidious API | **Blocked.** 403/530 on every reachable instance; same datacenter-IP problem. |
| InnerTube `player` API from the app | Needs visitor data + PO tokens in 2026; anonymous calls return `UNPLAYABLE`/400. Fragile. |
| NewPipeExtractor | Would work from the phone's residential IP, but adds a large, frequently-breaking extractor plus Rhino. Kept as a future option. |
| **Mobile watch page in the app WebView** | **Works.** A top-level navigation to `m.youtube.com/watch?v=…` has no origin/referer constraint. Verified: page title/channel/views rendered in the WebView and the app's WebView process produced 60+ seconds of active audio. |
| Self-hosted MP4s | Only works for content we own; cannot cover the curated YouTube catalogue. |

## Implemented

`VideoLessonPlayerScreen.kt`:

- `useMobileWatchPage` defaults to **true** for YouTube lessons.
- `MobileYouTubePlayer` loads `https://m.youtube.com/watch?v=<id>&t=<start>s` with a
  mobile Chrome user agent, JS + DOM storage on, and a `WebViewClient` that:
  - keeps `youtube.com` / `googlevideo.com` inside the WebView,
  - sends every other host to `Context.openExternal`,
  - blocks `intent://` / `vnd.youtube://` app-launch attempts,
  - treats a consent URL or a main-frame error as a failure and shows the overlay.
- `MOBILE_YOUTUBE_BRIDGE_JS` maps the existing `window.setYtSpeed` / `seekYtTo` /
  `pauseYt` helpers onto the page's `<video>` element and reports
  `onTimeUpdate` every 2 s, so the app's speed, seek and watch-progress features
  keep working.
- The embed is still available via **Try Embed** (IFrame API) and **Direct Embed**
  (`youtube-nocookie.com/iframe`), for devices where the mobile page is unavailable.
- An **Open in YouTube** chip is always visible over the player.

## Trade-offs

- The page is YouTube's mobile UI, so it carries YouTube chrome and pre-roll ads.
  Removing those would require extracting streams, which YouTube currently blocks
  from this network without a PO token.
- Playback needs network; the existing offline-download path still uses direct MP4s.
- If YouTube changes the mobile page, the embed and external fallbacks remain.

## How to verify

1. Video Lessons → any course → first episode.
2. The page should show the video title, channel and view count inside the player area.
3. Audio should start (or start after one tap); the app's speed/seek controls work via the bridge.
4. Tap **Open in YouTube** to confirm the external handoff still works.
