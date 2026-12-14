import { expect, test } from '@playwright/test';

test('robots.txt and the generated sitemap are reachable', async ({ page, request }) => {
  const robots = await request.get('/robots.txt');
  expect(robots.status()).toBe(200);
  const robotsText = await robots.text();
  expect(robotsText).toMatch(/Sitemap: https?:\/\/[^\s]+\/sitemap-index\.xml/);
  expect(robotsText).not.toContain('/sitemap.xml');

  const index = await request.get('/sitemap-index.xml');
  expect(index.status()).toBe(200);
  expect(await index.text()).toContain('/sitemap-0.xml');

  const sitemap = await request.get('/sitemap-0.xml');
  expect(sitemap.status()).toBe(200);
  const sitemapText = await sitemap.text();
  expect(sitemapText).toContain('/image/compress');
  expect(sitemapText).toContain('/images/batch');
  expect(sitemapText).toContain('/pdf/merge');
  expect(sitemapText).toContain('/word/to-docx');
  expect(sitemapText).toContain('/latex/');
  expect(sitemapText).toContain('/latex/editor');

  await page.goto('/about/');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://swift-utils.pages.dev/about/',
  );
});
