import { expect, test } from '@playwright/test';

test('the service worker caches the shell and a visited tool page', async ({ page, context }) => {
  await page.goto('/image/compress');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

  // A reload makes this navigation controlled, so the fetch handler stores it.
  await page.reload();
  await expect(page.locator('h1')).toBeVisible();

  const cached = await page.evaluate(async () => {
    const cache = await caches.open('swiftutils-v1');
    return {
      shell: Boolean(await cache.match('/')),
      tool: Boolean(await cache.match('/image/compress')),
    };
  });
  expect(cached.shell).toBe(true);
  expect(cached.tool).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Compress an image' })).toBeVisible();
  await context.setOffline(false);
});
