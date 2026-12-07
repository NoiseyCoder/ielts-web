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
page.on('pageerror', (error) => failures.push(`pageerror: ${error.message}`));

const tests = await (await fetch(`${BASE}/api/practice?pageSize=20`)).json();
const reading = tests.items.find((test) => test.kind === 'READING');
const writing = tests.items.find((test) => test.kind === 'WRITING');
const speaking = tests.items.find((test) => test.kind === 'SPEAKING');

async function attemptReading() {
  await page.goto(`${BASE}/practice/test/${reading.id}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  const correct = ['B', 'TRUE', 'FALSE', 'acreage'];
  const cards = page.locator('main .space-y-3 > div');
  const count = await cards.count();
  for (let i = 0; i < Math.min(count, correct.length); i += 1) {
    const card = cards.nth(i);
    const options = card.locator('label');
    const optionCount = await options.count();
    if (optionCount) {
      const target = correct[i] === 'TRUE' ? 0 : correct[i] === 'FALSE' ? 1 : 1;
      await options.nth(target).click();
    } else {
      await card.locator('input[type="text"], input:not([type])').fill(correct[i]);
    }
  }
  await page.getByRole('button', { name: /submit test/i }).click();
  await page.waitForTimeout(1200);
  const heading = await page.locator('h1').first().textContent();
  const band = await page.locator('text=/Band \\d/').first().textContent().catch(() => '');
  console.log('reading attempt:', heading?.trim(), band?.trim());
  if (!/Test complete/i.test(heading || '')) failures.push('reading result missing');
  await page.screenshot({ path: '/tmp/opencode/ui/result-reading-390.png', fullPage: true });
}

async function lessonProgress() {
  const lessons = await (await fetch(`${BASE}/api/lessons?pageSize=1`)).json();
  await page.goto(`${BASE}/learn/${lessons.items[0].id}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1600);
  const mark = page.getByRole('button', { name: /mark complete/i });
  if (await mark.count()) {
    await mark.click();
    await page.waitForTimeout(700);
    const completed = await page.getByText(/Lesson completed/i).count();
    console.log('lesson completed:', completed > 0);
    if (!completed) failures.push('lesson completion did not render');
  } else {
    console.log('lesson already completed');
  }
}

async function booking() {
  const centers = await (await fetch(`${BASE}/api/centers?pageSize=20`)).json();
  const center = centers.items.find((item) => item.name.includes('Agrabad'));
  await page.goto(`${BASE}/centers/${center.id}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  const bookingHeading = await page.getByRole('heading', { name: /reserve a seat/i }).count();
  console.log('booking form:', bookingHeading > 0);
  if (!bookingHeading) {
    failures.push('booking section missing');
    return;
  }
  if (await page.getByText(/Booking confirmed/i).count()) {
    console.log('booking already confirmed');
    return;
  }
  await page.getByRole('button', { name: 'Test date' }).click();
  await page.waitForTimeout(300);
  await page.locator('.rdp-day:not([disabled])').last().click();
  await page.selectOption('#center-time-slot', 'Morning');
  await page.getByRole('button', { name: /confirm booking/i }).click();
  await page.waitForTimeout(1200);
  const confirmed = await page.getByText(/Booking confirmed/i).count();
  console.log('booking submitted:', confirmed > 0);
  if (!confirmed) failures.push('booking confirmation missing');
  await page.getByRole('button', { name: /cancel booking/i }).click();
  await page.waitForTimeout(800);
  const cancelled = await page.getByText(/previous booking was cancelled/i).count();
  console.log('booking cancelled:', cancelled > 0);
  if (!cancelled) failures.push('booking cancellation did not render');
}

async function communityFlow() {
  const marker = `E2E smoke ${Date.now()}`;
  await page.goto(`${BASE}/community`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await page.fill('#community-post-title', marker);
  await page.fill('#community-post-body', 'Automated check of the community composer and comment thread.');
  await page.getByRole('button', { name: /share post/i }).click();
  await page.waitForTimeout(1200);
  const created = await page.getByText(marker, { exact: true }).count();
  console.log('post created:', created > 0);
  if (!created) {
    failures.push('new post did not appear in feed');
    return;
  }
  await page.getByRole('link', { name: marker, exact: true }).first().click();
  await page.waitForTimeout(900);
  const comment = `Comment ${Date.now()}`;
  const box = page.locator('#community-comment-body');
  await box.fill(comment);
  await page.getByRole('button', { name: /^(post|send|comment)$/i }).first().click().catch(async () => {
    await box.press('Enter');
  });
  await page.waitForTimeout(1200);
  const posted = await page.getByText(comment, { exact: true }).count();
  console.log('comment posted:', posted > 0);
  if (!posted) failures.push('new comment did not appear');
}

try {
  await attemptReading();
  await lessonProgress();
  await booking();
  await communityFlow();
} catch (error) {
  failures.push(error.message);
} finally {
  console.log(failures.length ? `FAILURES:\n${failures.join('\n')}` : 'E2E smoke passed');
  await browser.close();
  if (failures.length) process.exitCode = 1;
}
