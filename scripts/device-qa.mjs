const { chromium } = await import('playwright').catch(() =>
  import('/home/anax/.local/lib/node_modules/playwright/index.mjs'),
);

const browser = await chromium.connectOverCDP(process.env.CDP_URL || 'http://localhost:9222');
const context = browser.contexts()[0];
const page = context.pages().find((candidate) => candidate.url().includes(':3000')) || context.pages()[0];
if (!page) throw new Error('No Brave tab found');
await page.bringToFront();

const metrics = await page.evaluate(() => ({
  url: location.href,
  width: innerWidth,
  height: innerHeight,
  dpr: devicePixelRatio,
  ua: navigator.userAgent,
  overflow: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
}));
console.log('device viewport:', JSON.stringify(metrics));

const routes = [
  ['home', '/'],
  ['community', '/community'],
  ['practice', '/practice'],
  ['learn', '/learn'],
  ['centers', '/centers'],
  ['progress', '/progress'],
  ['profile', '/profile'],
  ['coach', '/coach'],
];

for (const [name, path] of routes) {
  await page.goto(`http://localhost:3000${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  const info = await page.evaluate(() => {
    const targets = [...document.querySelectorAll('button, a')].map((el) => {
      const rect = el.getBoundingClientRect();
      return { label: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 34), w: Math.round(rect.width), h: Math.round(rect.height) };
    }).filter((item) => item.w > 0 && item.h > 0 && (item.w < 44 || item.h < 44));
    return {
      h1: document.querySelector('h1')?.textContent?.trim() || '',
      overflow: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
      smallTargets: targets.length,
      examples: targets.slice(0, 4),
    };
  });
  await page.screenshot({ path: `/tmp/opencode/ui/device-${name}.png`, fullPage: false });
  console.log(
    `${name.padEnd(10)} h1="${info.h1.slice(0, 32)}" overflow=${info.overflow} small=${info.smallTargets}` +
      (info.smallTargets ? ` e.g. ${info.examples.map((item) => `${item.label}(${item.w}x${item.h})`).join(', ')}` : ''),
  );
}

// Check the bottom nav clears content after scrolling to the end.
await page.goto('http://localhost:3000/progress', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1400);
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(700);
const bottom = await page.evaluate(() => {
  const nav = [...document.querySelectorAll('nav')].find((node) => getComputedStyle(node).position === 'fixed');
  const cards = [...document.querySelectorAll('main .rounded-card')];
  return {
    navTop: nav ? Math.round(nav.getBoundingClientRect().top) : null,
    lastCardBottom: cards.length ? Math.round(cards.at(-1).getBoundingClientRect().bottom) : null,
    height: innerHeight,
  };
});
console.log('bottom nav clearance:', JSON.stringify(bottom));

await browser.close();
