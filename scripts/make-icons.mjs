import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const { chromium } = await import('playwright').catch(() =>
  import('/home/anax/.local/lib/node_modules/playwright/index.mjs'),
);

const svg = readFileSync(resolve('public/icons/icon.svg'), 'utf8');
const browser = await chromium.launch();
for (const size of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(
    `<style>html,body{margin:0;padding:0;background:transparent}svg{width:${size}px;height:${size}px;display:block}</style>${svg}`,
  );
  await page.screenshot({ path: resolve(`public/icons/icon-${size}.png`), omitBackground: true });
  await page.close();
}
await browser.close();
writeFileSync(resolve('public/icons/.generated'), new Date().toISOString());
console.log('Wrote public/icons/icon-192.png and icon-512.png');
