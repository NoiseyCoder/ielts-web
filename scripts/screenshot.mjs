import { mkdirSync } from 'node:fs';
const { chromium } = await import('playwright').catch(() =>
  import('/home/anax/.local/lib/node_modules/playwright/index.mjs'),
);

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = process.env.OUT_DIR || '/tmp/opencode/ui';
const WIDTH = Number(process.env.WIDTH || 390);
const HEIGHT = Number(process.env.HEIGHT || 844);
mkdirSync(OUT, { recursive: true });

const centers = await (await fetch(`${BASE}/api/centers?pageSize=1`)).json();
const tests = await (await fetch(`${BASE}/api/practice?pageSize=1`)).json();
const lessons = await (await fetch(`${BASE}/api/lessons?pageSize=1`)).json();
const posts = await (await fetch(`${BASE}/api/posts?pageSize=1`)).json();

const browser = await chromium.launch();

async function capture(context, name, path, { fullPage = true } = {}) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => undefined);
  await page.waitForTimeout(1200);
  const metrics = await page.evaluate(() => {
    const text = document.body?.innerText || '';
    const h1 = document.querySelector('h1')?.textContent?.trim() || '';
    const overflow = Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const small = [...document.querySelectorAll('button, a')].filter((element) => {
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && (rect.width < 40 || rect.height < 40);
    }).length;
    const stubs = /wired to the live contract|will be wired here|being wired/i.test(text);
    return { h1, overflow, small, stubs };
  });
  await page.screenshot({ path: `${OUT}/${name}-${WIDTH}.png`, fullPage });
  console.log(
    `${name.padEnd(14)} h1="${metrics.h1.slice(0, 38)}" overflow=${metrics.overflow} small=${metrics.small}` +
      `${metrics.stubs ? ' STUB' : ''}${errors.length ? ` errors=${errors.length}` : ''}`,
  );
  if (errors.length) console.log('  ', errors.slice(0, 3).join(' | ').slice(0, 300));
  await page.close();
}

const context = await browser.newContext({
  viewport: { width: WIDTH, height: HEIGHT },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  serviceWorkers: 'block',
});
const login = await context.request.post(`${BASE}/api/auth/login`, {
  data: { identifier: 'demo@ielts.bd', password: 'demo1234' },
});
console.log('login', login.status());

await capture(context, 'home', '/');
await capture(context, 'community', '/community');
await capture(context, 'post', `/community/${posts.items[0].id}`);
await capture(context, 'practice', '/practice');
await capture(context, 'test', `/practice/test/${tests.items[0].id}`, { fullPage: false });
await capture(context, 'learn', '/learn');
await capture(context, 'lesson', `/learn/${lessons.items[0].id}`, { fullPage: false });
await capture(context, 'centers', '/centers');
await capture(context, 'center', `/centers/${centers.items[0].id}`);
await capture(context, 'progress', '/progress');
await capture(context, 'profile', '/profile');
await capture(context, 'coach', '/coach');
await capture(context, 'erd', '/ERD.svg', { fullPage: false });
await context.close();

const guest = await browser.newContext({
  viewport: { width: WIDTH, height: HEIGHT },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  serviceWorkers: 'block',
});
await capture(guest, 'auth', '/auth', { fullPage: false });
await guest.close();

await browser.close();
console.log('screenshots in', OUT);
