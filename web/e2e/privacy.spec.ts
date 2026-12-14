import { expect, test } from '@playwright/test';

test('no request leaves the site origin', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    const sameOrigin = url.origin === 'http://127.0.0.1:4321';
    const localScheme = url.protocol === 'data:' || url.protocol === 'blob:';
    if (!sameOrigin && !localScheme) external.push(request.url());
  });

  await page.goto('/');
  await page.goto('/image/compress');
  await page.goto('/image/metadata');
  await page.goto('/images/batch');
  await page.goto('/pdf/merge');
  await page.goto('/word/docx-to-markdown');
  await page.goto('/latex/');
  await page.goto('/latex/editor');

  expect(external).toEqual([]);
});
