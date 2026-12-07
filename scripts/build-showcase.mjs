/**
 * Builds the feature-showcase PDF from the 23-item brief, the APK QA evidence
 * and the native-app comparison.
 *
 *   node scripts/build-showcase.mjs
 *   -> docs/showcase/ielts-prep-bd-showcase.pdf
 */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const { chromium } = await import('playwright').catch(() =>
  import('/home/anax/.local/lib/node_modules/playwright/index.mjs'),
);

const ROOT = resolve(import.meta.dirname, '..');
const SHOTS = '/tmp/opencode/ui/apk';
const OUT_DIR = resolve(ROOT, 'docs/showcase');
mkdirSync(OUT_DIR, { recursive: true });

function dataUri(file) {
  const path = file.startsWith('/') ? file : resolve(SHOTS, file);
  if (!existsSync(path)) return null;
  const ext = path.endsWith('.png') ? 'png' : 'jpeg';
  return `data:image/${ext};base64,${readFileSync(path).toString('base64')}`;
}

const shots = {
  home: dataUri('01-home.png'),
  community: dataUri('02-community.png'),
  realtime: dataUri('03-realtime.png'),
  reading: dataUri('04-reading-result.png'),
  speaking: dataUri('05-speaking.png'),
  lesson: dataUri('06-lesson.png'),
  booking: dataUri('07-center-booking.png'),
  predictor: dataUri('08-predictor.png'),
  report: dataUri('09-report-download.png'),
  coach: dataUri('10-coach.png'),
  centers: dataUri('11-centers.png'),
  username: dataUri('12-username.png'),
  final: dataUri('13-home-final.png'),
  erd: dataUri('16-erd.png'),
  reportPdf: dataUri('17-report-pdf.png'),
  erdPdf: dataUri('18-erd-pdf.png'),
  writing: dataUri('19-writing-chart.png'),
};

const features = [
  {
    n: 1,
    title: 'ERD as a scalable PDF',
    where: 'Progress → ERD tab, and /ERD.pdf',
    how: 'Open Progress, switch to ERD, zoom the diagram, then press “Download ERD PDF”. The same vector PDF is served at /ERD.pdf.',
    proof: 'Generated from the live SQLite schema (14 tables) with SVG + PDFKit. Vector text, not a bitmap. In-app viewer uses /ERD.svg.',
  },
  {
    n: 2,
    title: 'Real-time commenting without a reload',
    where: 'Community → any discussion',
    how: 'Open the same discussion on the phone and a laptop. Post a comment on one; it appears on the other without refreshing.',
    proof: 'Socket.IO room post:<id>; the server inserts into SQLite first, then emits comment:created. The APK re-test received a comment from a second client.',
  },
  {
    n: 3,
    title: 'Like / dislike with a live count',
    where: 'Community feed and discussion header',
    how: 'Tap the thumbs-up on the phone. The count changes on the laptop feed and detail page immediately. Tap again to remove it.',
    proof: 'One reaction per user per post, written in a transaction; reaction:updated is emitted to the post room and the feed room.',
  },
  {
    n: 4,
    title: 'Unique username check without reload',
    where: 'Auth → Create account → Username',
    how: 'Type “nadia” and watch “Already taken” appear. Replace it with a free name and watch “Available”. No submit needed.',
    proof: '350 ms debounce to GET /api/users/username-available; a unique index backs the final claim. Demonstrated in the APK (screenshot 12).',
  },
  {
    n: 5,
    title: 'Email and phone verification',
    where: 'Profile → Verify email or phone',
    how: 'Request an email code; the demo panel shows it (Ethereal/JSON mail). Enter the six digits. Repeat for phone. Profile badges flip to verified.',
    proof: 'Codes are hashed, expire in 10 minutes and allow five attempts. Real SMTP/Twilio hides the code; local demo paths show it, including under NODE_ENV=production.',
  },
  {
    n: 6,
    title: 'Multiple text boxes and dropdowns',
    where: 'Community composer; Center booking; Profile',
    how: 'Create a post with a title, body, category, skill and visibility (three selects). Book a center with date, time slot, test type and notes.',
    proof: 'Two real forms with 4+ inputs and 2–3 selects; values are validated with Zod on the server.',
  },
  {
    n: 7,
    title: 'Interactive rating system',
    where: 'Discussion → Rate this discussion; Center detail; Profile → App rating',
    how: 'Pick 4 stars, add a review, save. The average and count update on a second client. Rate a center and the app the same way.',
    proof: 'Per-user ratings for posts, centers and the app; rating:updated updates detail pages, the feed and the profile aggregate live.',
  },
  {
    n: 8,
    title: 'Pagination',
    where: 'Community feed; Practice; Learn; Centers',
    how: 'Press page 2 on the community feed. The URL becomes ?page=2, a new set of posts loads, and the browser Back button restores page 1.',
    proof: 'Server-side page/pageSize/total/totalPages; the client keeps filters in the query string.',
  },
  {
    n: 9,
    title: 'Audio and video from an external source',
    where: 'Learn → lesson; Practice → Listening; Practice → Speaking',
    how: 'Play the YouTube lesson. Open a listening test and play the recording. Record a speaking answer (HTTPS/localhost) and play it back.',
    proof: 'YouTube IDs and audio URLs are stored in SQLite. The listening clips are generated from the stored transcripts, not stock music.',
  },
  {
    n: 10,
    title: 'Google Maps and location',
    where: 'Centers',
    how: 'Show the embedded Google Map and the center list. On HTTPS/localhost press “Use my location” to sort by distance. On LAN HTTP the city filter is the fallback.',
    proof: 'Keyless Google Maps iframe. Browser geolocation requires a secure context; the app explains this instead of failing silently.',
  },
  {
    n: 11,
    title: 'Session / JWT authentication',
    where: 'Auth, Profile → Session, protected routes',
    how: 'Sign in. Open Profile and show the session expiry/JTI panel. Sign out, then open /progress and watch it redirect to /auth.',
    proof: 'httpOnly SameSite=Lax JWT cookie backed by a sessions table; logout deletes the session row, so an old cookie gets 401.',
  },
  {
    n: 12,
    title: 'On-device TensorFlow prediction',
    where: 'Progress → Band predictor',
    how: 'Wait for “Model loaded”, then move study hours from 0 to 40. The estimated band changes immediately, with no server call.',
    proof: 'TensorFlow.js model lazy-loaded from public/ml; verified on the phone with a 6.5 → 7.5 change. The model output is mapped back to the 4–9 band range.',
  },
  {
    n: 13,
    title: 'Upload, display and cloud storage',
    where: 'Profile → Upload vault; Community composer cover',
    how: 'Add a PNG/JPEG/PDF. It appears in the vault and can be reused as an avatar. Add a cover to a new post and see it in the feed.',
    proof: 'Local disk by default; S3/MinIO and Cloudinary adapters selected by env. The S3 path was exercised end-to-end (provider “s3”, object HTTP 200).',
  },
  {
    n: 14,
    title: 'Datepicker',
    where: 'Onboarding; Profile → Exam date; Center booking',
    how: 'Open the calendar, choose a date and save. The booking date is sent to the API and shown in the confirmation.',
    proof: 'react-day-picker with keyboard support; dates are validated server-side.',
  },
  {
    n: 15,
    title: 'GSAP animations',
    where: 'Every route',
    how: 'Move Home → Community → Practice. Cards stagger in, the band marker animates and the stat counters count up. Enable reduced motion to see the guard.',
    proof: 'gsap timelines in src/lib/gsap.tsx; prefers-reduced-motion disables the entrance work.',
  },
  {
    n: 16,
    title: 'Tailwind CSS',
    where: 'All screens',
    how: 'Inspect a card or button; styles come from Tailwind utilities and the @theme tokens (ink, paper, marigold, rule).',
    proof: 'Tailwind v4 with the Vite plugin; the production CSS is generated at build time.',
  },
  {
    n: 17,
    title: 'Modern workflow and build tools',
    where: 'Repository',
    how: 'Show git log, the Vite build output and the GitHub Actions workflow. Run npm run typecheck, npm test and npm run build live.',
    proof: 'Git history, Vite 6, TypeScript, npm scripts and .github/workflows/web-ci.yml.',
  },
  {
    n: 18,
    title: 'GraphQL API',
    where: '/graphql',
    how: 'Open the GraphiQL page and run a lessons/stats query, or POST the same query with curl.',
    proof: 'GraphQL Yoga schema in server/graphql.ts, mounted at /graphql. GraphiQL is enabled outside production.',
  },
  {
    n: 19,
    title: 'RESTful APIs',
    where: '/api/*; browser Network tab',
    how: 'Open DevTools → Network while loading the feed or submitting a booking. Show GET /api/posts, POST /api/bookings and GET /api/health.',
    proof: 'Express routers for auth, users, posts, comments, reactions, ratings, uploads, practice, lessons, centers, bookings, reports and AI.',
  },
  {
    n: 20,
    title: 'Crystal-style report',
    where: 'Progress → Download report',
    how: 'Press Download report. In the APK it saves through MediaStore and shows “Saved … to Downloads”; in a browser it downloads the PDF.',
    proof: 'PDFKit grouped report: candidate block, overall band, per-skill bars, attempts and activity. SAP Crystal Reports is Windows-only, so this is an honest Crystal-style equivalent.',
  },
  {
    n: 21,
    title: 'Modern frontend framework',
    where: 'Whole app',
    how: 'Show the React 19 component tree and install the PWA from the browser menu on HTTPS/localhost. It opens standalone with the app icon.',
    proof: 'React 19 + Vite + TypeScript; manifest and service worker active. Installability errors are empty on localhost.',
  },
  {
    n: 22,
    title: 'Containerization and CI/CD',
    where: 'Repository',
    how: 'Show Dockerfile, docker-compose.yml (optional MinIO profile) and the GitHub Actions workflow. The local demo runs through npm because Docker is not installed here.',
    proof: 'Multi-stage Dockerfile, compose stack and CI that runs typecheck, tests and build.',
  },
  {
    n: 23,
    title: 'Generative AI feature',
    where: 'AI coach',
    how: 'Ask “Make me a 7-day reading plan”. Show the provider badge. With no key the app still answers through the free community model or the built-in coach.',
    proof: 'Gemini → Pollinations OpenAI-compatible endpoint → deterministic offline coach. The badge reports the provider that actually answered.',
  },
  {
    n: 24,
    title: 'Item 24 — TBD',
    where: 'Awaiting the instructor',
    how: 'No additional task-specific feature has been announced. The router, API layer and database are ready for one.',
    proof: 'The requirement is documented as TBD in docs/specs/10-instructor-brief.md; nothing is claimed as implemented.',
  },
];

const shotCard = (src, caption) => src
  ? `<figure><img src="${src}" alt="${caption}"><figcaption>${caption}</figcaption></figure>`
  : '';

const featureCards = features.map((feature) => `
  <article class="feature">
    <div class="feature-head">
      <span class="num">${feature.n}</span>
      <h3>${feature.title}</h3>
      <span class="pass">DEMO READY</span>
    </div>
    <p><span class="label">Where</span> ${feature.where}</p>
    <p><span class="label">Do this</span> ${feature.how}</p>
    <p class="proof"><span class="label">Why it passes</span> ${feature.proof}</p>
  </article>`).join('');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>IELTS Prep BD — Feature Showcase & APK Demo Guide</title>
<style>
  :root { --ink:#22314A; --paper:#F8F3E8; --marigold:#E0A33E; --muted:#6B6257; --rule:#DED4C4; --forest:#2F6B4F; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: "Segoe UI", Roboto, "DejaVu Sans", Arial, sans-serif; color:var(--ink); font-size:9.4pt; line-height:1.45; }
  h1,h2,h3 { font-family: Georgia, "Times New Roman", serif; font-weight:600; margin:0; }
  h1 { font-size:30pt; line-height:1.05; }
  h2 { font-size:18pt; margin-bottom:10px; }
  h3 { font-size:11.5pt; }
  p { margin:4px 0; }
  .cover { height: 267mm; display:flex; flex-direction:column; justify-content:space-between; background:var(--ink); color:var(--paper); margin:-14mm -14mm 0; padding:24mm 20mm 18mm; }
  .cover .eyebrow { color:var(--marigold); letter-spacing:.22em; font-size:9pt; font-weight:700; text-transform:uppercase; }
  .cover .sub { font-size:13pt; color:#DCD3C4; max-width:150mm; margin-top:12px; }
  .cover .meta { display:flex; gap:12mm; font-size:9pt; color:#CFC5B5; border-top:1px solid rgba(248,243,232,.2); padding-top:8mm; }
  .cover .stamp { display:inline-flex; align-items:center; gap:8px; background:var(--marigold); color:var(--ink); font-weight:800; padding:8px 14px; border-radius:999px; font-size:9pt; letter-spacing:.06em; }
  .cover .icon { width:64px; height:64px; border-radius:16px; }
  .section { page-break-before: always; padding-top:4mm; }
  .kicker { color:var(--marigold); font-size:8.5pt; letter-spacing:.18em; text-transform:uppercase; font-weight:700; margin-bottom:4px; }
  .lead { font-size:10.5pt; color:var(--muted); max-width:165mm; margin:6px 0 14px; }
  .grid2 { display:grid; grid-template-columns:1fr 1fr; gap:6mm; }
  .card { background:#FFFCF6; border:1px solid var(--rule); border-radius:10px; padding:5mm; break-inside:avoid; }
  .card h3 { margin-bottom:4px; }
  .card p { color:var(--muted); }
  .feature { background:#FFFCF6; border:1px solid var(--rule); border-left:3px solid var(--marigold); border-radius:8px; padding:4mm 5mm; margin-bottom:3.2mm; break-inside:avoid; }
  .feature-head { display:flex; align-items:center; gap:8px; margin-bottom:3px; }
  .feature-head h3 { flex:1; }
  .num { display:inline-flex; width:22px; height:22px; align-items:center; justify-content:center; border-radius:50%; background:var(--ink); color:var(--paper); font-size:8.5pt; font-weight:800; flex:none; }
  .pass { font-size:7pt; font-weight:800; letter-spacing:.08em; color:var(--forest); background:#E5F0E9; border-radius:999px; padding:2px 7px; white-space:nowrap; }
  .label { display:inline-block; min-width:22mm; color:var(--marigold); font-weight:800; font-size:7.5pt; letter-spacing:.1em; text-transform:uppercase; }
  .feature .proof { color:var(--muted); font-size:8.7pt; }
  table { width:100%; border-collapse:collapse; font-size:8.3pt; }
  thead { display:table-header-group; }
  th { text-align:left; background:var(--ink); color:var(--paper); padding:5px 6px; font-size:7.5pt; letter-spacing:.05em; text-transform:uppercase; }
  td { border-bottom:1px solid var(--rule); padding:5px 6px; vertical-align:top; }
  tr { break-inside:avoid; }
  .pill { display:inline-block; border-radius:999px; padding:1px 7px; font-size:7.4pt; font-weight:800; }
  .ok { background:#E5F0E9; color:var(--forest); }
  .warn { background:#FFF0D2; color:#7A5312; }
  .note { background:#FFF7E6; border:1px solid #F0D9A8; border-radius:8px; padding:4mm 5mm; margin-top:5mm; }
  .note strong { color:#7A5312; }
  .gallery { display:grid; grid-template-columns:1fr 1fr; gap:5mm; }
  figure { margin:0; break-inside:avoid; background:#FFFCF6; border:1px solid var(--rule); border-radius:8px; overflow:hidden; }
  figure img { width:100%; display:block; }
  figcaption { font-size:8pt; color:var(--muted); padding:2.5mm 3mm; }
  .cover-shots { display:grid; grid-template-columns:1fr 1fr 1fr; gap:3mm; margin-top:6mm; }
  .cover-shots img { width:100%; border-radius:8px; border:1px solid rgba(255,255,255,.15); }
  .toc { columns:2; column-gap:12mm; font-size:9.5pt; }
  .toc p { margin:2px 0; }
  .toc span { color:var(--marigold); font-weight:800; display:inline-block; width:8mm; }
  .steps { counter-reset:step; }
  .steps li { margin-bottom:2.5mm; }
  code, .mono { font-family: "DejaVu Sans Mono", Consolas, monospace; font-size:8.2pt; background:#F1EADC; padding:1px 5px; border-radius:4px; }
  pre { background:#1B2638; color:#F4EEE3; border-radius:8px; padding:4mm; font-size:8pt; line-height:1.55; overflow:hidden; }
  .two-col { display:grid; grid-template-columns:1.05fr .95fr; gap:6mm; }
  .small { font-size:8.4pt; color:var(--muted); }
  .footer-note { margin-top:5mm; font-size:8pt; color:var(--muted); }
</style>
</head>
<body>

<section class="cover">
  <div>
    <img class="icon" src="${dataUri(resolve(ROOT, 'public/icons/icon-192.png')) || ''}" alt="">
    <p class="eyebrow" style="margin-top:14px">Instructor brief · 23 features + item 24</p>
    <h1 style="margin-top:8px">IELTS Prep BD<br>Feature Showcase<br>&amp; APK Demo Guide</h1>
    <p class="sub">A single route map for every required feature, with the exact screen, the action to perform, and the evidence that it works on an Android phone.</p>
    <div class="cover-shots">
      <img src="${shots.home || ''}" alt="">
      <img src="${shots.community || ''}" alt="">
      <img src="${shots.predictor || ''}" alt="">
    </div>
  </div>
  <div>
    <span class="stamp">23 / 23 REQUIRED FEATURES DEMOABLE</span>
    <div class="meta">
      <span><strong>Device</strong><br>Moto G7 Power · Android 15 · 360×652</span>
      <span><strong>Build</strong><br>React PWA + native WebView APK</span>
      <span><strong>Date</strong><br>December 2026</span>
    </div>
  </div>
</section>

<section class="section">
  <p class="kicker">How to run the demo</p>
  <h2>Start the app, sign in, install the APK</h2>
  <p class="lead">The backend and the PWA run on the laptop. The APK is a thin native shell around the same app, so every fix and every screen is shared.</p>
  <div class="two-col">
    <div class="card">
      <h3>Laptop</h3>
      <pre>npm install
npm run seed        # reset the demo data
npm run build
PORT=8788 NODE_ENV=production npm start</pre>
      <p class="small">Open <span class="mono">http://192.168.0.230:8788</span>. The dev loop is <span class="mono">npm run dev</span> (API 8787, web 3000).</p>
      <h3 style="margin-top:5mm">Demo accounts</h3>
      <p><span class="mono">demo@ielts.bd / demo1234</span> — Arif Hossain, band 7.0 target.</p>
      <p><span class="mono">nadia@ielts.bd / nadia1234</span> — Nadia Rahman, second client for realtime.</p>
    </div>
    <div class="card">
      <h3>Android APK</h3>
      <pre>cd android-apk
./build.sh
adb install -r ielts-prep-bd.apk</pre>
      <p class="small">The APK defaults to <span class="mono">http://192.168.0.230:8788</span>. Long-press the splash wordmark to change the server.</p>
      <p class="small" style="margin-top:3mm">For microphone, geolocation and service-worker features, use USB localhost:</p>
      <pre>adb reverse tcp:8788 tcp:8788
adb shell am force-stop bd.ielts.prep
adb shell am start -n bd.ielts.prep/.MainActivity \\
  --es server_url http://localhost:8788</pre>
      <p class="small">The report downloads through a native MediaStore bridge because this ROM has no DownloadManager service.</p>
    </div>
  </div>
  <div class="note">
    <strong>Ten-minute route.</strong> Home → Community (post + like, comment from the second client) → Practice (reading result, listening audio) → Learn (YouTube) → Centers (map + booking) → Progress (predictor + report + ERD) → Profile (upload + verification) → Coach. Leave the APK installed on the home screen for the device check.
  </div>
</section>

<section class="section">
  <p class="kicker">Requirement map</p>
  <h2>Where to showcase each brief item</h2>
  <p class="lead">Every row below is reachable from the bottom navigation. “Why it passes” points to the implementation, not just the screen.</p>
  ${featureCards}
</section>

<section class="section">
  <p class="kicker">Comparison</p>
  <h2>Against the original native Android app</h2>
  <p class="lead">The repository still contains the original Kotlin/Compose app under <span class="mono">app/</span>. The shipped APK wraps the React build, so this table separates shared behaviour from native-only modules.</p>
  <table>
    <thead><tr><th style="width:22%">Area</th><th style="width:30%">Original native app</th><th style="width:30%">Shipped React app / APK</th><th>Status</th></tr></thead>
    <tbody>
      <tr><td>Auth</td><td>Firebase phone OTP, Google Sign-In, guest mode</td><td>Email/password + username, email/phone OTP, JWT cookie, no guest mode</td><td><span class="pill warn">Different</span></td></tr>
      <tr><td>Practice</td><td>Reading/listening/writing/speaking with per-question explanations and AI evaluation</td><td>Same four skills, timed player, answer review, self-assessed speaking, length-based writing band</td><td><span class="pill warn">Simpler</span></td></tr>
      <tr><td>Mock exams</td><td>Weekly/monthly mocks, 160-minute flow, results and trend</td><td>No routed mock-exam module</td><td><span class="pill warn">Not shipped</span></td></tr>
      <tr><td>Lessons</td><td>Curated courses, YouTube/Piped search, offline download, reactions</td><td>Paginated lessons, YouTube player, saved progress</td><td><span class="pill warn">Different</span></td></tr>
      <tr><td>Centers</td><td>Mapbox/OSM, slot inventory, SSLCommerz sheet (simulated)</td><td>Google Maps iframe, geolocation, datepicker booking, seat count, cancellation</td><td><span class="pill warn">Different</span></td></tr>
      <tr><td>Community</td><td>Lesson comments and center ratings only</td><td>Full feed, posts, comments, reactions, ratings, uploads, realtime</td><td><span class="pill ok">Web extra</span></td></tr>
      <tr><td>Destinations / resources</td><td>Countries GraphQL browser, Open Library search</td><td>No routed equivalent</td><td><span class="pill warn">Not shipped</span></td></tr>
      <tr><td>Progress / ERD / AI</td><td>Home skill rows, static ERD viewer, no coach</td><td>Charts, TensorFlow predictor, generated ERD, Crystal-style report, AI coach</td><td><span class="pill ok">Web extra</span></td></tr>
    </tbody>
  </table>
  <div class="note">
    <strong>How to word it.</strong> “The brief’s 23 features are covered by the React build. The original native app also had mock exams, study destinations, a resource library and a simulated payment sheet; those are native-only modules and are not part of this APK. If item 24 turns out to be one of them, the router and API layer are ready to add it.”
  </div>
</section>

<section class="section">
  <p class="kicker">APK test report</p>
  <h2>What was exercised on the phone</h2>
  <p class="lead">Moto G7 Power (ZY323TBDZZ), LineageOS / Android 15, Brave 158 for the PWA, and the installed <span class="mono">bd.ielts.prep</span> APK driven through WebView DevTools at 360×652 CSS pixels.</p>
  <table>
    <thead><tr><th style="width:52%">In-app check</th><th>Result</th><th>Evidence</th></tr></thead>
    <tbody>
      <tr><td>Demo sign-in and home band card</td><td><span class="pill ok">PASS</span></td><td>01-home</td></tr>
      <tr><td>Community post, cover upload, comment, like, rating</td><td><span class="pill ok">PASS</span></td><td>02-community</td></tr>
      <tr><td>Second client comment arrives without reload</td><td><span class="pill ok">PASS</span></td><td>03-realtime</td></tr>
      <tr><td>Reading attempt and band result</td><td><span class="pill ok">PASS</span></td><td>04-reading</td></tr>
      <tr><td>Listening audio and speaking recorder UI</td><td><span class="pill ok">PASS</span></td><td>05-speaking</td></tr>
      <tr><td>Writing response box</td><td><span class="pill ok">PASS</span></td><td>—</td></tr>
      <tr><td>Lesson YouTube embed and completion</td><td><span class="pill ok">PASS</span></td><td>06-lesson</td></tr>
      <tr><td>Map, datepicker booking and cancellation</td><td><span class="pill ok">PASS</span></td><td>07-booking</td></tr>
      <tr><td>TensorFlow predictor changes with study hours</td><td><span class="pill ok">PASS</span></td><td>08-predictor</td></tr>
      <tr><td>Progress report saved through the native bridge</td><td><span class="pill ok">PASS</span></td><td>ielts-progress-demo.pdf</td></tr>
      <tr><td>Native file picker opens from the vault</td><td><span class="pill ok">PASS</span></td><td>DocumentsUI focused</td></tr>
      <tr><td>AI coach reply with a truthful provider badge</td><td><span class="pill ok">PASS</span></td><td>10-coach</td></tr>
      <tr><td>Location control explains the secure-context rule</td><td><span class="pill ok">PASS</span></td><td>11-centers</td></tr>
      <tr><td>Logout invalidates the session; username check is live</td><td><span class="pill ok">PASS</span></td><td>12-username</td></tr>
      <tr><td>Session survives an app force-stop after the cookie flush</td><td><span class="pill ok">PASS</span></td><td>Reopened to Home</td></tr>
    </tbody>
  </table>
  <h3 style="margin-top:6mm">Secure mode (USB localhost)</h3>
  <table>
    <thead><tr><th style="width:52%">Check</th><th>Result</th><th>Note</th></tr></thead>
    <tbody>
      <tr><td>window.isSecureContext</td><td><span class="pill ok">PASS</span></td><td>http://localhost:8788</td></tr>
      <tr><td>Service worker active / manifest loads</td><td><span class="pill ok">PASS</span></td><td>scope /, “IELTS Prep BD”</td></tr>
      <tr><td>Microphone API available</td><td><span class="pill ok">PASS</span></td><td>getUserMedia + MediaRecorder present</td></tr>
      <tr><td>Actual microphone capture</td><td><span class="pill warn">DEVICE</span></td><td>AudioRecord returns status −38 on this GSI ROM; the permission bridge grants, the OS audio source fails</td></tr>
      <tr><td>Geolocation API on a secure origin</td><td><span class="pill ok">PASS</span></td><td>Insecure-context message no longer appears; a fix depends on the phone's GPS</td></tr>
    </tbody>
  </table>
  <p class="footer-note">Reproduce: <span class="mono">node scripts/apk-webview-qa.mjs</span> after forwarding WebView DevTools to port 9223. All 15 checks above pass.</p>
</section>

<section class="section">
  <p class="kicker">Engineering log</p>
  <h2>Bugs found during this pass — and fixed</h2>
  <div class="grid2">
    <div class="card"><h3>Session lost on the APK</h3><p>The production cookie was marked <span class="mono">Secure</span> while the APK loaded HTTP, so the browser dropped it. The flag now follows the request transport. WebView cookies are also flushed every five seconds and on pause.</p></div>
    <div class="card"><h3>Report download did nothing</h3><p>WebView ignores the HTML <span class="mono">download</span> attribute and this ROM has no DownloadManager service. A native JS bridge now fetches the PDF with the session cookie and writes it through MediaStore.</p></div>
    <div class="card"><h3>Post cover never attached</h3><p>The upload endpoint returns <span class="mono">{ upload: { url } }</span>; the composer read <span class="mono">upload.url</span>. Fixed the destructuring; covers now persist and appear in the feed.</p></div>
    <div class="card"><h3>Feed counts were stale</h3><p>The feed only listened for new posts. It now subscribes to reaction, rating and comment events from the feed room, so two clients stay in sync.</p></div>
    <div class="card"><h3>Dead auth routes</h3><p><span class="mono">/auth/login</span> and <span class="mono">/auth/register</span> were missing, and the signed-out “Verify a code” / “Set your target” links bounced. The aliases exist and the dead links are gone.</p></div>
    <div class="card"><h3>Clear filters kept one filter</h3><p>Two state updates shared a stale query snapshot. Clearing now removes skill, difficulty and page in one update.</p></div>
    <div class="card"><h3>SVG upload XSS</h3><p>Any <span class="mono">image/*</span> was accepted, including scriptable SVG. The server allows only JPEG/PNG/WebP/GIF/PDF and serves uploads with <span class="mono">nosniff</span>.</p></div>
    <div class="card"><h3>Email/phone could not be added later</h3><p>Profile now edits both, rejects duplicates and resets the verified flag when the value changes. Demo verification codes are shown when delivery is local (Ethereal/JSON/no Twilio), including under production.</p></div>
    <div class="card"><h3>Listening audio was stock music</h3><p>The two listening tests now use speech generated from their own transcripts, and the second test has its own museum script instead of reusing campus housing.</p></div>
    <div class="card"><h3>Writing Task 1 had no chart</h3><p>The player now renders an accessible grouped bar chart from the seeded chart data, before the response box.</p></div>
    <div class="card"><h3>ERD was stale</h3><p>The diagram claimed 15 entities while the schema has 14 and omitted columns. It was regenerated from the schema and the count is derived, not hard-coded.</p></div>
  </div>
</section>

<section class="section">
  <p class="kicker">Evidence</p>
  <h2>Screens from the installed APK</h2>
  <p class="lead">Captured at 360×652 CSS pixels through WebView DevTools. The full set is in <span class="mono">docs/qa/device/</span> and <span class="mono">docs/showcase/</span>.</p>
  <div class="gallery">
    ${shotCard(shots.home, 'Home — target band, today plan and skill rows')}
    ${shotCard(shots.community, 'Community — composer with three dropdowns and a cover')}
    ${shotCard(shots.realtime, 'A comment from the second client arrives without a reload')}
    ${shotCard(shots.reading, 'Reading attempt result with a band')}
    ${shotCard(shots.lesson, 'Lesson player with an external YouTube embed')}
    ${shotCard(shots.booking, 'Center detail, datepicker and booking confirmation')}
    ${shotCard(shots.predictor, 'TensorFlow.js prediction on the phone')}
    ${shotCard(shots.coach, 'AI coach reply with a truthful provider badge')}
    ${shotCard(shots.username, 'Live username check: “Already taken”')}
    ${shotCard(shots.centers, 'Centers map and distance/city controls')}
    ${shotCard(shots.writing, 'Writing Task 1 with the seeded grouped bar chart')}
    ${shotCard(shots.erd, 'ERD viewer in the app')}
    ${shotCard(shots.reportPdf, 'Crystal-style progress report, first page')}
    ${shotCard(shots.erdPdf, 'ERD PDF page — 14 tables, vector output')}
  </div>
</section>

<section class="section">
  <p class="kicker">Defense notes</p>
  <h2>Limitations to state honestly</h2>
  <div class="card" style="margin-bottom:4mm">
    <h3>1. Crystal Report is a Crystal-style PDF</h3>
    <p>SAP Crystal Reports is a Windows-only runtime and is not available in this Linux/Node stack. The shipped report is generated with PDFKit from the live database and has the same grouped candidate/band/attempt sections. Call it “Crystal-style”; do not claim an <span class="mono">.rpt</span> file.</p>
  </div>
  <div class="card" style="margin-bottom:4mm">
    <h3>2. Cloud storage is an adapter, local disk is the default</h3>
    <p>S3/MinIO and Cloudinary are real adapters selected by environment variables, and the S3 path was exercised end-to-end (provider “s3”, object HTTP 200). The committed demo uses local disk so it runs without credentials. Set <span class="mono">S3_*</span> or <span class="mono">CLOUDINARY_*</span> to show the cloud path live.</p>
  </div>
  <div class="card" style="margin-bottom:4mm">
    <h3>3. Microphone capture is blocked by this ROM</h3>
    <p>In USB-localhost secure mode the app has a secure context, the manifest and service worker are active, and <span class="mono">getUserMedia</span> reaches the OS. This LineageOS GSI returns <span class="mono">AudioRecord status −38</span> (“Could not start audio source”) for every app, so the recording cannot be demonstrated on this handset. The same flow works in a browser/phone with a working audio HAL. Do not claim the phone's mic is broken in the app.</p>
  </div>
  <div class="card" style="margin-bottom:4mm">
    <h3>4. Geolocation and PWA install need a secure origin</h3>
    <p>Browsers only expose geolocation and service workers on HTTPS or localhost. Use the USB-localhost APK mode, or deploy the PWA over HTTPS. The LAN HTTP demo still satisfies the brief through the embedded Google Map, and the app explains the fallback instead of failing silently.</p>
  </div>
  <div class="card" style="margin-bottom:4mm">
    <h3>5. Native-only modules are not in the web build</h3>
    <p>The original Kotlin app had mock exams, study destinations, an Open Library resource browser, offline lesson downloads and a simulated SSLCommerz sheet. The React build covers the 23 brief items but does not route those modules. If item 24 is one of them, say it is queued; the API and router are ready.</p>
  </div>
  <div class="card">
    <h3>6. Docker was authored, not executed</h3>
    <p>Docker is not installed on this machine. The multi-stage Dockerfile, compose stack and GitHub Actions workflow are present and the local npm build/test path is green. Do not claim a local container run.</p>
  </div>
</section>

<section class="section">
  <p class="kicker">Appendix</p>
  <h2>Commands and evidence index</h2>
  <div class="two-col">
    <div class="card">
      <h3>Quality gates</h3>
      <pre>npm run typecheck
npm test            # 20 tests
npm run build
npm run smoke
npm run smoke:realtime
npm run smoke:rubric
npm run check:pwa
node scripts/apk-webview-qa.mjs</pre>
      <p class="small">The APK suite needs the phone connected and WebView DevTools forwarded to 9223.</p>
    </div>
    <div class="card">
      <h3>Where the evidence lives</h3>
      <p><span class="mono">docs/qa/README.md</span> — device pass and reproduce steps.</p>
      <p><span class="mono">docs/qa/device/</span> — phone screenshots.</p>
      <p><span class="mono">docs/showcase/</span> — this PDF and the APK screens.</p>
      <p><span class="mono">docs/ERD.pdf</span> — scalable ERD.</p>
      <p><span class="mono">docs/specs/01-rubric-matrix.md</span> — 23-row route/API map.</p>
      <p><span class="mono">docs/specs/10-instructor-brief.md</span> — honest deltas.</p>
      <p><span class="mono">android-apk/</span> — shell, build script and signed APK.</p>
    </div>
  </div>
  <div class="note" style="margin-top:6mm">
    <strong>One-sentence summary.</strong> Every one of the 23 brief features is implemented and reachable from the shipped React app and the installed APK; the only literal gap is SAP Crystal Reports, which is replaced by a documented Crystal-style PDF, and item 24 is still TBD.
  </div>
</section>

</body>
</html>`;

writeFileSync(resolve(OUT_DIR, 'feature-showcase.html'), html);
console.log('HTML written', resolve(OUT_DIR, 'feature-showcase.html'));

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(html, { waitUntil: 'load' });
await page.evaluate(() => document.fonts?.ready);
await page.pdf({
  path: resolve(OUT_DIR, 'ielts-prep-bd-showcase.pdf'),
  format: 'A4',
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: '<div style="font-family:Arial,sans-serif;font-size:7px;color:#8A8072;width:100%;padding:0 14mm;display:flex;justify-content:space-between"><span>IELTS Prep BD — Feature Showcase</span><span>December 2026</span></div>',
  footerTemplate: '<div style="font-family:Arial,sans-serif;font-size:7px;color:#8A8072;width:100%;padding:0 14mm;text-align:right"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
  margin: { top: '16mm', right: '14mm', bottom: '16mm', left: '14mm' },
});

const { statSync } = await import('node:fs');
const pdfPath = resolve(OUT_DIR, 'ielts-prep-bd-showcase.pdf');
console.log('PDF written', pdfPath, `${(statSync(pdfPath).size / 1024).toFixed(0)} KB`);
await browser.close();
