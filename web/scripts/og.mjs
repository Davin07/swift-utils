import { chromium } from '@playwright/test';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:4321';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(`${base}/`);
await page.evaluate(() => document.fonts.ready);
await page.addStyleTag({
  content: 'html{scrollbar-width:none} ::-webkit-scrollbar{display:none}',
});
await page.screenshot({ path: 'public/og.png' });
await browser.close();
console.log('Wrote public/og.png from', base);
