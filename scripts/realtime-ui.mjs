const { chromium } = await import('playwright').catch(() =>
  import('/home/anax/.local/lib/node_modules/playwright/index.mjs'),
);

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const browser = await chromium.launch();
const viewer = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
const actor = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });

const [viewerLogin, actorLogin] = await Promise.all([
  viewer.request.post(`${BASE}/api/auth/login`, { data: { identifier: 'demo@ielts.bd', password: 'demo1234' } }),
  actor.request.post(`${BASE}/api/auth/login`, { data: { identifier: 'nadia@ielts.bd', password: 'nadia1234' } }),
]);
console.log('logins', viewerLogin.status(), actorLogin.status());

const posts = await (await fetch(`${BASE}/api/posts?pageSize=1`)).json();
const postId = posts.items[0].id;
const page = await viewer.newPage();
await page.goto(`${BASE}/community/${postId}`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);

const comment = `Live from Nadia ${Date.now()}`;
const likeButton = page.getByRole('button', { name: /likes/i }).first();
const before = (await likeButton.innerText()).trim();
const commentResponse = await actor.request.post(`${BASE}/api/posts/${postId}/comments`, { data: { body: comment } });
console.log('comment api', commentResponse.status());
const seen = await page.getByText(comment, { exact: true }).waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
console.log('comment arrived without reload:', seen);

const reactionResponse = await actor.request.post(`${BASE}/api/reactions`, { data: { targetType: 'post', targetId: postId, type: 'LIKE' } });
console.log('reaction api', reactionResponse.status());
await page.waitForTimeout(1200);
const after = (await likeButton.innerText()).trim();
console.log('like count before/after:', before, '->', after);
await page.screenshot({ path: '/tmp/opencode/ui/realtime-viewer-390.png', fullPage: true });

await browser.close();
if (!seen || before === after) {
  console.error('realtime UI check failed');
  process.exitCode = 1;
} else {
  console.log('realtime UI passed');
}
