# Feature → File → Code Map

Every required feature, the files that implement it, and a short excerpt from the running code.
Line numbers refer to the committed tree (`7b28b37`). Full report: `docs/FINAL-REPORT.md`.
Excerpts are abridged: `...` marks omitted props or arguments, never invented code.

---

## 1. ERD as a scalable PDF

**Files:** `scripts/build-erd.mjs`, `docs/ERD.svg`, `docs/ERD.pdf`, `public/ERD.pdf`, `src/screens/progress.tsx`

The ERD is generated from `server/schema.sql`; nothing is hand-drawn.

```js
// scripts/build-erd.mjs:426-431
function pdfDocument(file) {
  const doc = new PDFDocument({ size: 'A3', layout: 'landscape', margin: 24, ... });
  const stream = createWriteStream(file);
  doc.pipe(stream);
  const scale = Math.min((doc.page.width - 48) / W, (doc.page.height - 48) / H);
  const subtitle = `${entityCount} entities · SQLite · ...`;
```

```tsx
// src/screens/progress.tsx:96-100
<a href="/ERD.pdf" download ...>Download ERD PDF</a>
<iframe src="/ERD.svg" title="IELTS Prep BD database entity relationship diagram" ... />
```

## 2. Real-time commenting (own database, no reload)

**Files:** `server/routes/comments.ts`, `server/sockets.ts`, `src/screens/community.tsx`

```ts
// server/routes/comments.ts:78-85
const comment = mapComment(row);
emitToPost(post.id, 'comment:created', { postId: post.id, comment });
res.status(201).json({ comment });
```

```tsx
// src/screens/community.tsx:319-321
socket.on('reaction:updated', onReactionUpdated);
socket.on('rating:updated', onRatingUpdated);
socket.on('comment:created', onCommentCreated);
```

## 3. Like/dislike with live counts

**Files:** `server/routes/reactions.ts`, `src/features/community/CommunityParts.tsx`, `src/screens/community.tsx`

```ts
// server/routes/reactions.ts:84-91
const next = counts(targetType, targetId);
const payload = { targetType, targetId, ...next, myReaction };
if (targetType === 'post' || targetType === 'comment') {
  emitToPost(postId, 'reaction:updated', payload);
} else {
  emitToFeed('reaction:updated', payload);
}
res.json(payload);
```

## 4. Real-time unique username check

**Files:** `server/routes/users.ts`, `src/features/auth/UsernameField.tsx`

```ts
// server/routes/users.ts:15-18
const taken = Boolean(get('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', raw));
if (!taken) {
  res.json({ available: true, suggestions: [] });
```

```tsx
// src/features/auth/UsernameField.tsx:50
`/api/users/username-available?username=${encodeURIComponent(username)}`
```

## 5. Email and phone verification

**Files:** `server/routes/auth.ts`, `server/mail.ts`, `src/screens/auth.tsx`

```ts
// server/routes/auth.ts:199-215
const code = sixDigitCode();
const expiresAt = Date.now() + 10 * 60 * 1000;
run('UPDATE verification_codes SET consumed_at = ? WHERE user_id = ? AND channel = ? AND consumed_at IS NULL', ...);
run(`INSERT INTO verification_codes (id, user_id, channel, destination, code_hash, expires_at, attempts, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`, ...);
```

```ts
// server/mail.ts:79-80 — local demo path
console.log(`[demo-sms] ${to}: ${code}`);
return { sent: true, demo: true };
```

Confirmation enforces expiry, five attempts and a hashed comparison (`server/routes/auth.ts:245-275`).

## 6. Multiple text boxes and dropdown lists

**Files:** `src/screens/community.tsx`, `src/features/centers/CenterDetail.tsx`

```tsx
// src/screens/community.tsx:170-186
<div className="grid gap-4 sm:grid-cols-2">
  <Field label="Category" htmlFor={categoryId}>
    <Select id={categoryId} value={category} ...>
  </Field>
  <Field label="Skill" htmlFor={skillId}>
    <Select id={skillId} value={skill} ...>
  </Field>
</div>
<Field label="Visibility" htmlFor={visibilityId} ...>
  <Select id={visibilityId} value={visibility} ...>
```

The booking form adds a date field, two selects and a notes textarea (`CenterDetail.tsx:335-360`).

## 7. Interactive real-time rating

**Files:** `server/routes/ratings.ts`, `src/screens/profile.tsx`, `src/features/centers/CenterDetail.tsx`

```ts
// server/routes/ratings.ts:28-36
function notify(targetType: string, targetId: string, average: number, count: number) {
  const payload = { targetType, targetId, average, count };
  if (targetType === 'post') emitToPost(targetId, 'rating:updated', payload);
  else if (targetType === 'center') emitToRoom('centers', 'rating:updated', payload);
  else emitToAll('rating:updated', payload);
}
```

```tsx
// src/screens/profile.tsx:87
socket.on('rating:updated', onRating);
```

## 8. Pagination

**Files:** `server/routes/posts.ts`, `server/routes/practice.ts`, `server/routes/lessons.ts`, `server/routes/centers.ts`, `src/screens/community.tsx`

```ts
// server/routes/posts.ts:61-64
export function listPosts(userId: string, query: PostQuery) {
  const page = Math.max(1, query.page || 1);
  const pageSize = Math.min(24, Math.max(1, query.pageSize || 6));
  const offset = (page - 1) * pageSize;
```

```ts
// server/routes/posts.ts:82-93 — LIMIT/OFFSET + page metadata
`${POST_SELECT} ${clause} ORDER BY p.created_at DESC LIMIT ? OFFSET ?`
return { items: rows.map(mapPost), ...pageMeta(page, pageSize, total) };
```

## 9. Embedded audio/video from the database

**Files:** `server/seed.ts`, `src/screens/learn.tsx`, `src/features/practice/PracticePlayer.tsx`, `public/audio/`

```ts
// server/seed.ts:122-123 — media URLs stored on the test rows
['LISTENING', 'Campus Housing', 'Listening · Section 1', 'Easy', 10, listeningPayload, '/audio/campus-housing.mp3', null],
['LISTENING', 'Museum Tour', 'Listening · Section 2', 'Medium', 10, museumPayload, '/audio/museum-tour.mp3', null],
```

```tsx
// src/screens/learn.tsx:253-261 — YouTube iframe from the lesson row
const embedUrl = `https://www.youtube.com/embed/${encodeURIComponent(lesson.youtubeId)}?...`;
<iframe ref={iframeRef} src={embedUrl} title={lesson.title} ... allowFullScreen />
```

```tsx
// src/features/practice/PracticePlayer.tsx:319
<audio className="mt-4 w-full" controls preload="metadata" src={test.audioUrl}>...</audio>
```

## 10. Google Maps + live location

**Files:** `src/features/centers/CenterMap.tsx`, `src/screens/centers.tsx`

```tsx
// src/features/centers/CenterMap.tsx:6-18
const query = `${center.lat},${center.lng}`;
const embedUrl = `https://www.google.com/maps?q=${query}&z=13&output=embed`;
...
<iframe src={embedUrl} title={`Map showing ${center.name}`} loading="lazy" ... />
```

```tsx
// src/screens/centers.tsx:62-65
navigator.geolocation.getCurrentPosition(
  ({ coords }) => {
    setOrigin({ lat: coords.latitude, lng: coords.longitude });
```

## 11. Session / JWT auth

**Files:** `server/auth.ts`, `server/routes/auth.ts`, `src/lib/session.tsx`, `src/screens/profile.tsx`

```ts
// server/auth.ts:40-52
export function createSession(userId: string, userAgent = '') {
  const id = uuid();
  const expiresAt = Date.now() + SESSION_TTL_MS;
  run('INSERT INTO sessions (id, user_id, user_agent, expires_at, created_at) VALUES (?, ?, ?, ?, ?)', ...);
  const token = jwt.sign({ sub: userId, jti: id }, JWT_SECRET, { expiresIn: '7d' });
```

```ts
// server/auth.ts:58-65
res.cookie(SESSION_COOKIE, token, {
  httpOnly: true,
  sameSite: 'lax',
  secure: req.secure || forwardedProto === 'https',
  expires: new Date(expiresAt),
  path: '/',
});
```

## 12. On-device ML prediction (TensorFlow.js)

**Files:** `src/features/progress/BandPredictor.tsx`, `public/ml/model.json`, `scripts/train-band-model.mjs`

```tsx
// src/features/progress/BandPredictor.tsx:32-37
void tf.loadLayersModel('/ml/model.json').then((result) => {
  loadedModel = result;
  const warmupInput = tf.zeros([1, 5]);
  const warmupResult = result.predict(warmupInput);
```

```tsx
// src/features/progress/BandPredictor.tsx:62-68
const input = tf.tensor2d([normalizePredictorInputs(inputs)], [1, 5]);
const prediction = model.predict(input);
const value = outputs[0].dataSync()[0];
setPredictedBand(predictedBandFromOutput(value));
```

## 13. Upload + display + cloud storage

**Files:** `server/routes/uploads.ts`, `server/storage.ts`, `src/features/profile/UploadVault.tsx`, `server/index.ts`

```ts
// server/storage.ts:100-106
export async function putFile(file: Express.Multer.File): Promise<StoredFile> {
  if (process.env.S3_ENDPOINT && process.env.S3_BUCKET && ...) return uploadToS3(file);
  if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_UPLOAD_PRESET) return uploadToCloudinary(file);
  // local disk fallback
```

```ts
// server/storage.ts:90-93
const base = (process.env.S3_PUBLIC_URL || `${endpoint}/${bucket}`).replace(/\/$/, '');
return { url: `${base}/${key}`, provider: 's3', ... };
```

```tsx
// src/features/profile/UploadVault.tsx:33-34
const result = await api.upload<{ upload: UploadItem }>(file);
onUploaded(result.upload);
```

## 14. Datepicker

**Files:** `src/components/design/DatePicker.tsx`, `src/screens/auth.tsx`, `src/screens/profile.tsx`, `src/features/centers/CenterDetail.tsx`

```tsx
// src/components/design/DatePicker.tsx:42-49
<DayPicker
  mode="single"
  selected={selected}
  onSelect={(date) => {
    if (date) {
      const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
      onChange(local.toISOString().slice(0, 10));
```

Used for exam date (`auth.tsx`, `profile.tsx`) and booking date (`CenterDetail.tsx:342`).

## 15. GSAP animations

**Files:** `src/lib/gsap.tsx`, `src/components/app/AppShell.tsx`, `src/screens/home.tsx`

```tsx
// src/lib/gsap.tsx:12-22
const context = gsap.context(() => {
  const targets = gsap.utils.toArray<HTMLElement>('[data-reveal]');
  gsap.from(targets, {
    y: 12, opacity: 0, duration: 0.34, stagger: 0.05, ease: 'power2.out',
  });
}, ref);
```

```tsx
// src/components/app/AppShell.tsx:41
const tween = gsap.fromTo(ref.current, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.24, ... });
```

## 16. Tailwind CSS

**Files:** `src/index.css`, `vite.config.ts`, `tailwind` plugin in `package.json`

```css
/* src/index.css:1,27-31 */
@import "tailwindcss";
@theme {
  --color-bone: #f6f1e7;
  --color-paper: #fffcf6;
  --color-ink: #1c1b18;
  --color-indigo: #243044;
```

```ts
// vite.config.ts:5-6
plugins: [react(), tailwindcss()],
```

## 17. Modern workflow tools (Git, Vite)

**Files:** `package.json`, `vite.config.ts`, `.github/workflows/web-ci.yml`, git history

```json
// package.json:10-20
"build": "tsc -p tsconfig.json && vite build",
"dev:web": "vite --host 0.0.0.0 --port 3000",
"typecheck": "tsc -p tsconfig.json --noEmit && tsc -p tsconfig.server.json --noEmit",
"smoke": "node scripts/e2e-smoke.mjs",
"smoke:realtime": "node scripts/realtime-ui.mjs",
```

## 18. GraphQL

**Files:** `server/graphql.ts`, `server/index.ts`

```ts
// server/graphql.ts:37-44
type Stats { users: Int!, posts: Int!, comments: Int!, lessons: Int!, centers: Int!, attempts: Int! }
type Query {
  me: User
  posts(page: Int, pageSize: Int, skill: String): PostPage!
  lessons(skill: String): [Lesson!]!
  stats: Stats!
}
```

```ts
// server/index.ts:61
app.use('/graphql', yoga as unknown as express.RequestHandler);
```

## 19. REST / SOAP APIs

**Files:** `server/index.ts`, `server/routes/*.ts`

```ts
// server/index.ts:38-61
app.get('/api/health', ...);
app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/posts', postsRoutes);
app.use('/api/reactions', reactionsRoutes);
app.use('/api/ratings', ratingsRoutes);
app.use('/api/uploads', uploadsRoutes);
app.use('/api/lessons', lessonsRoutes);
app.use('/api/practice', practiceRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/ai', aiRoutes);
app.use('/graphql', yoga);
```

## 20. Crystal Report

**Files:** `server/routes/reports.ts`, `src/screens/progress.tsx`

```ts
// server/routes/reports.ts:41-44
const doc = new PDFDocument({ size: 'A4', margin: 48, ... });
res.setHeader('Content-Type', 'application/pdf');
res.setHeader('Content-Disposition', `attachment; filename="ielts-progress-${user.username}.pdf"`);
doc.pipe(res);
```

```ts
// server/routes/reports.ts:49-52 — report header, not a browser print
doc.rect(0, 0, doc.page.width, 132).fill(PAPER);
doc.fillColor(INK).font('Helvetica-Bold').fontSize(26).text('Candidate Progress Report', left, 66);
```

Crystal-style equivalent: grouped header, candidate block, per-skill bands, attempts table and activity counts. SAP `.rpt` is Windows-only.

## 21. Modern frontend framework

**Files:** `src/App.tsx`, `package.json`, `src/main.tsx`

```json
// package.json:46-49
"react": "^19.0.0",
"react-day-picker": "^10.0.2",
"react-dom": "^19.0.0",
"react-router-dom": "^7.18.7",
```

```tsx
// src/App.tsx:44-63 — routed screens
<Route path="/auth" element={<AuthGate />} />
<Route path="/community" element={<CommunityScreen />} />
<Route path="/practice" element={<PracticeScreen />} />
<Route path="/learn" element={<LearnScreen />} />
<Route path="/centers" element={<CentersScreen />} />
<Route path="/progress" element={<ProgressScreen />} />
```

## 22. Containerization / CI

**Files:** `Dockerfile`, `docker-compose.yml`, `.github/workflows/web-ci.yml`

```dockerfile
# Dockerfile:8-20
FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
COPY --from=build /app/dist ./dist
COPY server ./server
COPY public ./public
CMD ["tsx", "server/index.ts"]
```

```yaml
# .github/workflows/web-ci.yml:18-21
- run: npm ci
- run: npm run typecheck
- run: npm test
- run: npm run build
```

## 23. Generative AI

**Files:** `server/ai.ts`, `server/routes/ai.ts`, `src/screens/coach.tsx`

```ts
// server/ai.ts:92-99
export async function coach(messages: ChatMessage[]) {
  const gemini = await callGemini(messages).catch(() => null);
  if (gemini) return { reply: gemini, provider: 'gemini' };
  const free = await callFreeLlm(messages).catch(() => null);
  if (free) return { reply: free, provider: 'free-llm' };
  return { reply: fallbackReply(last), provider: 'offline' };
}
```

```ts
// server/routes/ai.ts:18
router.post('/coach', requireAuth, rateLimit(12, 60 * 1000, ...), async (req, res) => {
```

## 24. Item 24 (TBD)

No code, by definition. The seam is one Express router plus one route in `src/App.tsx`; the brief says details are still to be announced (`docs/specs/10-instructor-brief.md`).

---

## Google sign-in (added after the brief)

**Files:** `src/lib/firebase.ts`, `src/lib/session.tsx`, `src/screens/auth.tsx`, `src/screens/google-return.tsx`, `server/routes/auth.ts`, `android-apk/java/bd/ielts/prep/MainActivity.java`

```ts
// src/lib/firebase.ts:55-68 — redirect in the APK, popup in a browser
export async function signInWithGoogle(): Promise<GoogleIdentity | null> {
  if (isEmbeddedShell()) {
    await signInWithRedirect(firebaseAuth, googleProvider);
    return null;
  }
  const credential = await Promise.race([signInWithPopup(firebaseAuth, googleProvider), timeout]);
  return await toIdentity(credential.user);
}
```

```ts
// server/routes/auth.ts:116-124 — verify Firebase ID token with public keys
const { payload } = await jwtVerify(parsed.data.idToken, firebaseJwks, {
  issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
  audience: FIREBASE_PROJECT_ID,
});
const provider = claims.firebase?.sign_in_provider;
if (provider !== 'google.com') { ... }
```

```tsx
// src/screens/google-return.tsx:16-26 — finish the redirect inside the WebView
const identity = await completeGoogleRedirect();
await api.post('/api/auth/google', { idToken: identity.idToken });
window.location.replace('/');
```

```java
// android-apk/.../MainActivity.java:404-410 — keep Firebase auth in the WebView
if (host != null && (host.equals(appHost)
        || host.equals("localhost")
        || host.equals("accounts.google.com")
        || host.endsWith(".google.com")
        || host.endsWith(".firebaseapp.com"))) {
    return false;
}
```

---

## Android APK shell

**Files:** `android-apk/java/bd/ielts/prep/MainActivity.java`, `android-apk/AndroidManifest.xml`, `android-apk/build.sh`

```java
// MainActivity.java:303 — native bridge used by the report button
webView.addJavascriptInterface(new DownloadBridge(), "AndroidDownload");
```

```bash
# android-apk/build.sh:31-76 — Gradle-free build
"$BUILD_TOOLS/aapt" package -f -m ...
javac -source 17 -target 17 ...
"$BUILD_TOOLS/d8" --lib "$PLATFORM" --min-api 24 --output "$OUT/dex" @"$OUT/classes.txt"
"$BUILD_TOOLS/zipalign" -f 4 "$OUT/app-unsigned.apk" "$OUT/app-aligned.apk"
"$BUILD_TOOLS/apksigner" sign ...
```

---

## Supporting files

| Concern | File |
|---|---|
| Database schema (14 tables) | `server/schema.sql` |
| Seed data + media URLs | `server/seed.ts` |
| Socket rooms/events | `server/sockets.ts` |
| Shared HTTP helpers | `server/http.ts`, `server/db.ts` |
| Report generation | `server/routes/reports.ts` |
| ERD generator | `scripts/build-erd.mjs` |
| APK QA suite | `scripts/apk-webview-qa.mjs` |
| Feature/rubric matrix | `docs/specs/01-rubric-matrix.md` |
| Full report | `docs/FINAL-REPORT.md` |
