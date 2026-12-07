const { chromium } = await import('playwright').catch(() =>
  import('/home/anax/.local/lib/node_modules/playwright/index.mjs'),
);

const BASE = process.env.BASE_URL || 'http://localhost:4173';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);

const cdp = await context.newCDPSession(page);
const manifest = await cdp.send('Page.getAppManifest');
const installability = await cdp.send('Page.getInstallabilityErrors');
const sw = await page.evaluate(async () => {
  if (!('serviceWorker' in navigator)) return { supported: false };
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((resolve) => setTimeout(() => resolve(null), 5000)),
  ]);
  return { supported: true, active: Boolean(registration?.active), scope: registration?.scope || null };
});
const links = await page.evaluate(() => [...document.querySelectorAll('link[rel="manifest"], link[rel="apple-touch-icon"]')].map((el) => el.getAttribute('href')));

console.log('manifest url:', manifest.url);
console.log('manifest errors:', manifest.errors);
console.log('installability errors:', installability.installabilityErrors);
console.log('service worker:', sw);
console.log('links:', links);
console.log('page errors:', errors);
await browser.close();
if (manifest.errors.length || installability.installabilityErrors.length || !sw.active) {
  process.exitCode = 1;
} else {
  console.log('PWA installability passed');
}
