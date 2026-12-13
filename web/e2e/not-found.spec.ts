import { expect, test } from '@playwright/test';

test('an unknown URL answers 404 with the site own page', async ({ page }) => {
  const response = await page.goto('/nope-404');

  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1, name: 'No page at this address' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to the hub' })).toHaveAttribute('href', '/tools/');
  await expect(page.getByRole('link', { name: 'Browse image tools' })).toHaveAttribute('href', '/image/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
});
