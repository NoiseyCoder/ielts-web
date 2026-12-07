const { chromium } = await import('playwright').catch(() =>
  import('/home/anax/.local/lib/node_modules/playwright/index.mjs'),
);

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
const login = await context.request.post(`${BASE}/api/auth/login`, { data: { identifier: 'demo@ielts.bd', password: 'demo1234' } });
console.log('login', login.status());
const page = await context.newPage();
const failures = [];
const check = (label, value) => {
  console.log(`${label}: ${value}`);
  if (!value) failures.push(label);
};

// ML predictor loads and reacts to a slider.
await page.goto(`${BASE}/progress`, { waitUntil: 'networkidle' });
await page.getByText('Band predictor').scrollIntoViewIfNeeded();
const modelLoaded = await page.getByText('Model loaded', { exact: true }).waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
check('TensorFlow model loaded', modelLoaded);
const bandBefore = (await page.getByText('Estimated band').locator('..').innerText()).replace(/\s+/g, ' ');
await page.locator('#predictor-studyHours').focus();
await page.keyboard.press('End');
await page.waitForTimeout(600);
const bandAfter = (await page.getByText('Estimated band').locator('..').innerText()).replace(/\s+/g, ' ');
check('predictor responds to slider', bandBefore !== bandAfter);

// Rating UI updates the average.
const centers = await (await fetch(`${BASE}/api/centers?pageSize=20`)).json();
const center = centers.items.find((item) => item.city === 'Sylhet');
await page.goto(`${BASE}/centers/${center.id}`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1800);
const averageBefore = await page.getByText(/\/ 5/).first().innerText();
await page.getByRole('radio', { name: '1 star' }).click();
await page.waitForTimeout(700);
const averageAfter = await page.getByText(/\/ 5/).first().innerText();
check('center rating updates', averageBefore !== averageAfter);

// Feed pagination changes URL and records.
await page.goto(`${BASE}/community`, { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
const firstTitle = await page.locator('article h3, article a[href^="/community/"]').first().innerText();
await page.locator('nav[aria-label="Pagination"] button').filter({ hasText: /^2$/ }).first().click();
await page.waitForTimeout(900);
check('feed pagination URL', page.url().includes('page=2'));
const secondTitle = await page.locator('article h3, article a[href^="/community/"]').first().innerText();
check('feed pagination changes records', firstTitle !== secondTitle);

// Listening audio and YouTube lesson embed.
const tests = await (await fetch(`${BASE}/api/practice?pageSize=20`)).json();
const listening = tests.items.find((item) => item.kind === 'LISTENING');
await page.goto(`${BASE}/practice/test/${listening.id}`, { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
const audio = await page.locator('audio').count();
check('listening audio player', audio > 0);

const lessons = await (await fetch(`${BASE}/api/lessons?pageSize=1`)).json();
await page.goto(`${BASE}/learn/${lessons.items[0].id}`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
const youtube = await page.locator('iframe[src*="youtube"]').count();
check('YouTube lesson embed', youtube > 0);

// Keyless Google Maps embed.
await page.goto(`${BASE}/centers`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
const map = await page.locator('iframe[src*="google.com/maps"]').count();
check('Google Maps embed', map > 0);

// ERD and report PDFs are served.
for (const [label, path] of [['ERD PDF', '/ERD.pdf'], ['progress report PDF', '/api/reports/progress.pdf']]) {
  const response = await context.request.get(`${BASE}${path}`);
  check(label, response.status() === 200 && (response.headers()['content-type'] || '').includes('pdf'));
}

console.log(failures.length ? `FAILURES: ${failures.join(', ')}` : 'rubric sweep passed');
await browser.close();
if (failures.length) process.exitCode = 1;
