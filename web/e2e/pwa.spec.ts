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
    // Read the cache the worker actually created instead of pinning a name:
    // bumping VERSION in public/sw.js must not break this test.
    const keys = await caches.keys();
    const name = keys.find((key) => key.startsWith('swiftutils-')) ?? keys[0];
    if (!name) return { shell: false, tool: false };
    const cache = await caches.open(name);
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
