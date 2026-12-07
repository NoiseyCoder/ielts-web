const { chromium } = await import('playwright').catch(() =>
  import('/home/anax/.local/lib/node_modules/playwright/index.mjs'),
);

const API = 'http://localhost:8787';
const DEV = 'http://localhost:3000'; // requires: adb reverse tcp:3000 tcp:3000
const PROD = 'http://localhost:8788'; // requires: adb reverse tcp:8788 tcp:8788

async function getItems(path) {
  const response = await fetch(`${API}${path}`);
  return (await response.json()).items;
}

const [centers, tests, lessons, posts] = await Promise.all([
  getItems('/api/centers?pageSize=20'),
  getItems('/api/practice?pageSize=20'),
  getItems('/api/lessons?pageSize=20'),
  getItems('/api/posts?pageSize=20'),
]);
const reading = tests.find((test) => test.kind === 'READING');
const listening = tests.find((test) => test.kind === 'LISTENING');
const speaking = tests.find((test) => test.kind === 'SPEAKING');
const center = centers[0];
const lesson = lessons[0];
const post = posts[0];

const browser = await chromium.connectOverCDP(process.env.CDP_URL || 'http://localhost:9222');
const context = browser.contexts()[0];
const page = context.pages().find((candidate) => candidate.url().includes('3000')) || context.pages()[0];
await page.bringToFront();

const failures = [];
async function capture(name, path, evaluate) {
  await page.goto(`${DEV}${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1700);
  const info = await page.evaluate(() => ({
    h1: document.querySelector('h1')?.textContent?.trim() || '',
    overflow: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
    fixedNavs: [...document.querySelectorAll('nav')].filter((nav) => getComputedStyle(nav).position === 'fixed').length,
    audio: document.querySelectorAll('audio').length,
    iframes: [...document.querySelectorAll('iframe')].map((frame) => frame.getAttribute('src')?.slice(0, 70)),
    buttons: [...document.querySelectorAll('button')].map((button) => button.textContent?.trim()).filter(Boolean).slice(0, 8),
  }));
  if (evaluate) await evaluate();
  await page.screenshot({ path: `/tmp/opencode/ui/device-${name}.png`, fullPage: false });
  console.log(`${name.padEnd(12)} h1="${info.h1.slice(0, 30)}" overflow=${info.overflow} nav=${info.fixedNavs} audio=${info.audio} iframes=${info.iframes.length}`);
  if (info.overflow > 0) failures.push(`${name} horizontal overflow`);
  return info;
}

await capture('post', `/community/${post.id}`);
await capture('center', `/centers/${center.id}`, async () => {
  const form = await page.getByRole('heading', { name: /reserve a seat/i }).count();
  console.log('center booking form:', form > 0);
  if (!form) failures.push('booking form missing on device');
});
await capture('reading', `/practice/test/${reading.id}`);
await capture('listening', `/practice/test/${listening.id}`, async () => {
  const audio = await page.locator('audio').count();
  console.log('listening audio on device:', audio > 0);
  if (!audio) failures.push('listening audio missing');
});
await capture('speaking', `/practice/test/${speaking.id}`, async () => {
  const record = await page.getByRole('button', { name: /record answer/i }).count();
  console.log('speaking recorder on device:', record > 0);
  if (!record) failures.push('speaking recorder missing');
});
await capture('lesson-detail', `/learn/${lesson.id}`, async () => {
  const frame = await page.locator('iframe[src*="youtube"]').count();
  console.log('YouTube iframe on device:', frame > 0);
});
await capture('centers-list', '/centers');
await capture('progress-detail', '/progress');

// Predictor on the real phone.
await page.getByText('Band predictor').scrollIntoViewIfNeeded();
const loaded = await page.getByText('Model loaded', { exact: true }).waitFor({ timeout: 25000 }).then(() => true).catch(() => false);
const before = (await page.getByText('Estimated band').locator('..').innerText()).replace(/\s+/g, ' ');
await page.locator('#predictor-studyHours').focus();
await page.keyboard.press('End');
await page.waitForTimeout(700);
const after = (await page.getByText('Estimated band').locator('..').innerText()).replace(/\s+/g, ' ');
console.log(`device ML loaded=${loaded} changed=${before !== after} (${before.slice(0, 22)} -> ${after.slice(0, 22)})`);
if (!loaded || before === after) failures.push('device predictor failed');
await page.screenshot({ path: '/tmp/opencode/ui/device-predictor.png', fullPage: false });

// Production build: PWA installability and demo login on the real phone.
await page.goto(PROD, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
if (new URL(page.url()).pathname.startsWith('/auth')) {
  const demo = page.getByRole('button', { name: /demo student/i }).first();
  if (await demo.count()) {
    await demo.click();
    await page.waitForTimeout(3500);
  }
}
const cdp = await context.newCDPSession(page);
const manifest = await cdp.send('Page.getAppManifest');
const installability = await cdp.send('Page.getInstallabilityErrors');
const sw = await page.evaluate(async () => {
  if (!('serviceWorker' in navigator)) return { supported: false, active: false, scope: null };
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((resolve) => setTimeout(() => resolve(null), 6000)),
  ]);
  return { supported: true, active: Boolean(registration?.active), scope: registration?.scope || null };
});
console.log('device manifest errors:', manifest.errors.length, 'installability:', installability.installabilityErrors.length, 'sw:', sw);
if (manifest.errors.length || installability.installabilityErrors.length || !sw.active) failures.push('device PWA failed');
await page.screenshot({ path: '/tmp/opencode/ui/device-prod-home.png', fullPage: false });

console.log(failures.length ? `FAILURES: ${failures.join(', ')}` : 'device detail QA passed');
await browser.close();
if (failures.length) process.exitCode = 1;
