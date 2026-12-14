import { expect, test } from '@playwright/test';

test('the hub lists PDF and Word as built, with no later-wave rows', async ({ page }) => {
  await page.goto('/tools/');
  await page.waitForFunction(() => {
    const island = document.querySelector('astro-island');
    return island !== null && !island.hasAttribute('ssr');
  });

  await expect(page.locator('.ledger-category', { hasText: 'PDF' })).toContainText('9 tools');
  await expect(page.locator('.ledger-category', { hasText: 'Word' })).toContainText('4 tools');
  await expect(page.locator('.ledger-category', { hasText: 'LaTeX' })).toContainText('1 tool');
  await expect(page.locator('.ledger-name', { hasText: 'Merge PDFs' })).toBeVisible();
  await expect(page.locator('.ledger-name', { hasText: 'DOCX to Markdown' })).toBeVisible();
  await expect(page.locator('.ledger-name', { hasText: 'LaTeX editor' })).toBeVisible();
  await expect(page.getByText('later wave')).toHaveCount(0);
  await expect(page.getByText('Not built yet')).toHaveCount(0);
});

test('search, favorites and recent work from localStorage', async ({ page }) => {
  await page.goto('/tools/');
  await page.waitForFunction(() => {
    const island = document.querySelector('astro-island');
    return island !== null && !island.hasAttribute('ssr');
  });
  await page.keyboard.press('Control+k');
  const search = page.getByLabel('Search tools');
  await expect(search).toBeFocused();

  await search.fill('crop');
  await expect(page.locator('.ledger-name', { hasText: 'Crop' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Compress', exact: true })).toBeHidden();

  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/image\/crop\/?$/);

  await page.goto('/tools/');
  await expect(page.locator('.chip', { hasText: 'Crop' })).toBeVisible();

  await page.getByRole('button', { name: 'Compress: add to favorites' }).click();
  await expect(page.locator('.chip', { hasText: 'Compress' })).toBeVisible();

  await page.reload();
  await expect(page.locator('.chip', { hasText: 'Compress' })).toBeVisible();
  await expect(page.locator('.chip', { hasText: 'Crop' })).toBeVisible();
});
