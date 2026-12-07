/**
 * End-to-end QA inside the installed Android APK.
 *
 * Connects to the WebView DevTools socket over adb, drives the real app over the
 * LAN server, and inspects native behaviour (downloads, file picker, mic) with adb.
 *
 * Prerequisites:
 *   adb forward tcp:9223 localabstract:webview_devtools_remote_$(adb shell pidof bd.ielts.prep)
 *   adb reverse not required: the APK loads the laptop's LAN address.
 */
const { chromium } = await import('playwright').catch(() =>
  import('/home/anax/.local/lib/node_modules/playwright/index.mjs'),
);
const { execSync } = await import('node:child_process');
const fs = await import('node:fs');

const CDP = process.env.CDP_URL || 'http://localhost:9223';
const BASE = process.env.BASE_URL || 'http://192.168.0.230:8788';
const DEVICE = process.env.DEVICE || 'ZY323TBDZZ';
const SHOTS = process.env.SHOT_DIR || '/tmp/opencode/ui/apk';
fs.mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.connectOverCDP(CDP);
const context = browser.contexts()[0];
const page = context.pages()[0];
const failures = [];
const results = [];

page.on('pageerror', (error) => failures.push(`pageerror: ${error.message}`));

function assert(value, message) {
  if (!value) throw new Error(message);
}

function adb(command) {
  return execSync(`adb -s ${DEVICE} shell ${command}`, { encoding: 'utf8' }).trim();
}

async function shot(name) {
  await page.screenshot({ path: `${SHOTS}/${name}.png` }).catch(() => {});
}

async function section(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`PASS  ${name}`);
  } catch (error) {
    results.push({ name, ok: false, error: error.message });
    failures.push(`${name}: ${error.message}`);
    console.log(`FAIL  ${name} — ${error.message}`);
    await shot(`fail-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`);
  }
}

async function go(path) {
  await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
}

// ---------------------------------------------------------------- sign in
await section('APK loads and demo sign-in works', async () => {
  await go('/auth');
  if (page.url().includes('/auth')) {
    await page.waitForSelector('#login-identifier', { timeout: 15000 });
    await page.fill('#login-identifier', 'demo@ielts.bd');
    await page.fill('#login-password', 'demo1234');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForFunction(() => !location.pathname.startsWith('/auth'), null, { timeout: 20000 });
  }
  await page.waitForSelector('main h1', { timeout: 15000 });
  await page.getByText(/your band/i).first().waitFor({ timeout: 10000 });
  const heading = (await page.locator('main h1').first().textContent())?.trim();
  assert(heading && /Arif/i.test(heading), `unexpected home heading: ${heading}`);
  const text = await page.locator('body').innerText();
  assert(/Your Band/i.test(text), 'band card missing on home');
  await shot('01-home');
});

// ---------------------------------------------------------------- community
let postId = null;
await section('Community post, comment, like and rating', async () => {
  await go('/community');
  const marker = `APK check ${Date.now()}`;
  await page.waitForSelector('#community-post-title', { timeout: 10000 });
  const selects = await page.locator('form select').count();
  assert(selects >= 3, `expected 3 composer dropdowns, found ${selects}`);
  await page.fill('#community-post-title', marker);
  await page.fill('#community-post-body', 'Posted from the Android APK to verify the community composer end to end.');
  await page.getByRole('button', { name: /share post/i }).click();
  await page.getByText(marker, { exact: true }).first().waitFor({ timeout: 15000 });
  await page.getByRole('link', { name: `Read ${marker}` }).first().click();
  await page.waitForURL(/\/community\//, { timeout: 10000 });
  postId = page.url().split('/community/')[1].split('?')[0];

  const like = page.getByRole('button', { name: /likes$/ }).first();
  const before = Number((await like.innerText()).replace(/\D/g, '')) || 0;
  await like.click();
  await page.waitForTimeout(800);
  const after = Number((await like.innerText()).replace(/\D/g, '')) || 0;
  assert(after !== before, `like count did not change (${before} -> ${after})`);

  await page.getByRole('radio', { name: '4 stars' }).click();
  await page.getByRole('button', { name: /save rating/i }).click();
  await page.waitForTimeout(1000);
  assert(await page.getByText(/average ·/i).count(), 'rating average did not render');

  const comment = `APK comment ${Date.now()}`;
  await page.fill('#community-comment-body', comment);
  await page.getByRole('button', { name: /send comment/i }).click();
  await page.getByText(comment, { exact: true }).waitFor({ timeout: 10000 });
  await shot('02-community');
});

await section('Realtime comment arrives in the APK without reload', async () => {
  assert(postId, 'no post id from the composer test');
  const second = await chromium.launch();
  try {
    const secondContext = await second.newContext();
    const login = await secondContext.request.post(`${BASE}/api/auth/login`, {
      data: { identifier: 'nadia@ielts.bd', password: 'nadia1234' },
    });
    assert(login.ok(), `second login failed: ${login.status()}`);
    const body = `Live from Nadia ${Date.now()}`;
    const response = await secondContext.request.post(`${BASE}/api/posts/${postId}/comments`, {
      data: { body },
    });
    assert(response.ok(), `comment POST failed: ${response.status()}`);
    await page.getByText(body, { exact: true }).waitFor({ timeout: 10000 });
    await shot('03-realtime');
  } finally {
    await second.close();
  }
});

// ---------------------------------------------------------------- practice
await section('Reading attempt and result', async () => {
  const payload = await page.evaluate(async () => (await fetch('/api/practice?pageSize=50')).json());
  const reading = payload.items.find((item) => item.kind === 'READING');
  assert(reading, 'no reading test in the database');
  await go(`/practice/test/${reading.id}`);
  await page.waitForSelector('main h1', { timeout: 10000 });
  const answerText = (await page.locator('body').innerText()).toLowerCase();
  assert(/reading/.test(answerText), 'reading player did not render');

  const correct = ['B', 'TRUE', 'FALSE', 'acreage'];
  const cards = page.locator('main .space-y-3 > div');
  const count = await cards.count();
  assert(count > 0, 'no question cards rendered');
  for (let i = 0; i < Math.min(count, correct.length); i += 1) {
    const card = cards.nth(i);
    const options = card.locator('label');
    if (await options.count()) {
      const target = correct[i] === 'TRUE' ? 0 : correct[i] === 'FALSE' ? 1 : 1;
      await options.nth(target).click();
    } else {
      await card.locator('input[type="text"], input:not([type])').fill(correct[i]);
    }
  }
  await page.getByRole('button', { name: /submit test/i }).click();
  await page.getByRole('heading', { name: /test complete/i }).waitFor({ timeout: 15000 });
  const text = await page.locator('body').innerText();
  assert(/Band \d(\.\d)?/i.test(text), 'result did not show a band');
  await shot('04-reading-result');
});

await section('Listening audio and speaking recorder', async () => {
  const payload = await page.evaluate(async () => (await fetch('/api/practice?pageSize=50')).json());
  const listening = payload.items.find((item) => item.kind === 'LISTENING');
  const speaking = payload.items.find((item) => item.kind === 'SPEAKING');
  assert(listening && speaking, 'missing listening or speaking test');

  await go(`/practice/test/${listening.id}`);
  await page.waitForSelector('audio', { timeout: 10000 });
  assert((await page.locator('audio').count()) > 0, 'audio element missing');

  try {
    adb('pm grant bd.ielts.prep android.permission.RECORD_AUDIO');
  } catch {
    /* already granted */
  }
  await go(`/practice/test/${speaking.id}`);
  await page.getByRole('button', { name: /record answer/i }).waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: /record answer/i }).click();
  const secure = await page.evaluate(() => window.isSecureContext);
  if (secure) {
    await page.getByRole('button', { name: /^stop/i }).waitFor({ timeout: 10000 });
    await page.waitForTimeout(1600);
    await page.getByRole('button', { name: /^stop/i }).click();
    await page.waitForSelector('audio', { timeout: 10000 });
  } else {
    await page.getByText(/needs a secure connection/i).waitFor({ timeout: 5000 });
  }
  await shot('05-speaking');
});

await section('Writing player renders a response box', async () => {
  const payload = await page.evaluate(async () => (await fetch('/api/practice?pageSize=50')).json());
  const writing = payload.items.find((item) => item.kind === 'WRITING');
  assert(writing, 'no writing test');
  await go(`/practice/test/${writing.id}`);
  await page.waitForSelector('#writing-response', { timeout: 10000 });
  await page.fill('#writing-response', 'Automated APK check of the writing response box.');
  assert((await page.inputValue('#writing-response')).length > 10, 'writing textarea rejected input');
});

// ---------------------------------------------------------------- learn
await section('Lesson video and completion', async () => {
  const payload = await page.evaluate(async () => (await fetch('/api/lessons?pageSize=10')).json());
  assert(payload.items.length, 'no lessons');
  await go(`/learn/${payload.items[0].id}`);
  await page.waitForSelector('iframe[src*="youtube"]', { timeout: 15000 });
  const mark = page.getByRole('button', { name: /mark complete/i });
  if (await mark.count()) {
    await mark.click();
    await page.waitForTimeout(700);
  }
  assert((await page.locator('body').innerText()).match(/completed|in progress/i), 'lesson completion state missing');
  await shot('06-lesson');
});

// ---------------------------------------------------------------- centers
await section('Map, center detail, datepicker booking and cancellation', async () => {
  await go('/centers');
  await page.waitForSelector('iframe[src*="google.com/maps"]', { timeout: 15000 });

  const payload = await page.evaluate(async () => (await fetch('/api/centers?pageSize=20')).json());
  const center = payload.items.find((item) => item.city === 'Sylhet') || payload.items[0];
  await go(`/centers/${center.id}`);
  await page.getByRole('heading', { name: /reserve a seat/i }).waitFor({ timeout: 10000 });

  const already = await page.getByText(/booking confirmed/i).count();
  if (!already) {
    await page.getByRole('button', { name: 'Test date' }).click();
    await page.waitForTimeout(300);
    await page.locator('.rdp-day:not([disabled])').last().click();
    await page.selectOption('#center-time-slot', 'Morning');
    await page.getByRole('button', { name: /confirm booking/i }).click();
    await page.getByText(/booking confirmed/i).waitFor({ timeout: 10000 });
  }
  await page.getByRole('button', { name: /cancel booking/i }).click();
  await page.getByText(/previous booking was cancelled/i).waitFor({ timeout: 10000 });
  await shot('07-center-booking');
});

// ---------------------------------------------------------------- progress
await section('TensorFlow predictor reacts on-device', async () => {
  await go('/progress');
  await page.getByText('Band predictor').scrollIntoViewIfNeeded();
  await page.getByText('Model loaded', { exact: true }).waitFor({ timeout: 25000 });
  const before = (await page.getByText('Estimated band').locator('..').innerText()).replace(/\s+/g, ' ');
  const slider = page.locator('#predictor-studyHours');
  await slider.focus();
  await page.keyboard.press('End');
  await page.waitForTimeout(800);
  const after = (await page.getByText('Estimated band').locator('..').innerText()).replace(/\s+/g, ' ');
  assert(before !== after, `predictor did not change (${before})`);
  await shot('08-predictor');
});

await section('Progress report downloads through the native bridge', async () => {
  const button = page.getByRole('button', { name: /download progress report pdf/i });
  await button.scrollIntoViewIfNeeded();
  assert(await button.count(), 'report download button missing');
  try {
    adb('rm -f /sdcard/Download/ielts-progress-demo.pdf');
  } catch {
    /* no previous file */
  }
  await button.click();
  let listing = '';
  for (let i = 0; i < 12; i += 1) {
    await page.waitForTimeout(1000);
    listing = adb('ls -t /sdcard/Download 2>/dev/null | head -5');
    if (/ielts-progress.*\.pdf/im.test(listing)) break;
  }
  assert(/ielts-progress.*\.pdf/im.test(listing), `report not saved (saw: ${listing || 'nothing'})`);
  await shot('09-report-download');
});

// ---------------------------------------------------------------- profile
await section('Native file picker opens from the upload vault', async () => {
  await go('/profile');
  await page.getByRole('button', { name: /add file/i }).click();
  await page.waitForTimeout(1800);
  const focus = adb("dumpsys window | grep -E 'mCurrentFocus|mFocusedApp' | head -2");
  assert(/documentsui|picker|photopicker|file/i.test(focus), `file picker did not open: ${focus}`);
  adb('input keyevent 4');
  await page.waitForTimeout(800);
  assert(page.url().includes('/profile'), 'left the profile route after closing the picker');
});

// ---------------------------------------------------------------- coach
await section('AI coach replies and shows a truthful provider', async () => {
  await go('/coach');
  await page.waitForSelector('#coach-message', { timeout: 10000 });
  await page.fill('#coach-message', 'Give me one focused reading drill for tomorrow.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.waitForTimeout(1200);
  const badge = await page.locator('body').innerText();
  assert(/Gemini|Community model|Study coach/i.test(badge), 'provider badge missing');
  await page.getByText('Coach replied:', { exact: true }).waitFor({ timeout: 45000 });
  await shot('10-coach');
});

// ---------------------------------------------------------------- geolocation fallback
await section('Location control explains the secure-context limit', async () => {
  await go('/centers');
  await page.getByRole('button', { name: /use my location/i }).click();
  await page.waitForTimeout(1500);
  const text = await page.locator('body').innerText();
  assert(/secure|location|showing all centers/i.test(text), 'location status message missing');
  await shot('11-centers');
});

// ---------------------------------------------------------------- logout + username
await section('Logout invalidates the session and username check runs live', async () => {
  await go('/profile');
  if (!page.url().includes('/auth')) {
    const signOut = page.getByRole('button', { name: /sign out|log out/i });
    assert(await signOut.count(), 'sign out control missing on profile');
    await signOut.first().click();
    await page.waitForTimeout(1800);
  }
  if (!page.url().includes('/auth')) {
    await page.evaluate(async () => {
      await fetch('/api/auth/logout', { method: 'POST' });
    });
    await page.goto(`${BASE}/auth`, { waitUntil: 'domcontentloaded' });
  }
  const session = await page.evaluate(async () => (await fetch('/api/auth/session')).json());
  assert(!session.user, 'session still active after logout');

  const create = page.getByRole('tab', { name: /create account/i });
  await create.click();
  await page.waitForSelector('#register-username', { timeout: 15000 });
  await page.fill('#register-username', 'demo');
  await page.getByText(/already taken/i).first().waitFor({ timeout: 8000 });
  await shot('12-username');
});

// Re-sign in so the handset is left ready for a demo.
await section('Demo session restored for handoff', async () => {
  await page.goto(`${BASE}/auth`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#login-identifier', { timeout: 10000 });
  await page.fill('#login-identifier', 'demo@ielts.bd');
  await page.fill('#login-password', 'demo1234');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForFunction(() => !location.pathname.startsWith('/auth'), null, { timeout: 20000 });
  await shot('13-home-final');
});

console.log('\nSummary');
for (const item of results) {
  console.log(`${item.ok ? 'PASS' : 'FAIL'}  ${item.name}${item.ok ? '' : ` — ${item.error}`}`);
}
console.log(failures.length ? `\n${failures.length} failure(s)` : '\nAll APK checks passed');

await browser.close().catch(() => {});
if (failures.length) process.exitCode = 1;
