import { expect, test } from '@playwright/test';

test('search, favorites and recent work from localStorage', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => {
    const island = document.querySelector('astro-island');
    return Boolean(island) && !island.hasAttribute('ssr');
  });
  await page.keyboard.press('Control+k');
  const search = page.getByLabel('Search tools');
  await expect(search).toBeFocused();

  await search.fill('crop');
  await expect(page.locator('.ledger-name', { hasText: 'Crop' })).toBeVisible();
  await expect(page.locator('.ledger-name', { hasText: 'Compress' })).toBeHidden();

  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/image\/crop\/?$/);

  await page.goto('/');
  await expect(page.locator('.chip', { hasText: 'Crop' })).toBeVisible();

  await page.getByRole('button', { name: 'Compress: add to favorites' }).click();
  await expect(page.locator('.chip', { hasText: 'Compress' })).toBeVisible();

  await page.reload();
  await expect(page.locator('.chip', { hasText: 'Compress' })).toBeVisible();
  await expect(page.locator('.chip', { hasText: 'Crop' })).toBeVisible();
});
