import { test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { appendExif } from '../fixtures/exif';
import { makePdf } from '../fixtures/pdf';
import { makeDocx } from '../fixtures/docx';

const SHOTS = 'build/shots';

async function makeJpeg(page: Page, width: number, height: number, quality: number): Promise<Buffer> {
  const base64 = await page.evaluate(
    ({ width, height, quality }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No canvas context');
      context.fillStyle = '#ded7c8';
      context.fillRect(0, 0, width, height);
      for (let index = 0; index < 14; index += 1) {
        context.fillStyle = index % 2 === 0 ? '#c0441f' : '#171511';
        context.fillRect((index * width) / 14, 0, width / 28, height);
      }
      context.fillStyle = '#f7f5ee';
      context.fillRect(0, height / 2 - 40, width, 80);
      return canvas.toDataURL('image/jpeg', quality).split(',')[1] ?? '';
    },
    { width, height, quality },
  );
  return Buffer.from(base64, 'base64');
}

async function hydrate(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const island = document.querySelector('astro-island');
    return island !== null && !island.hasAttribute('ssr');
  });
}

async function settle(page: Page): Promise<void> {
  // Hide the scrollbar so the PNG is exactly the viewport width.
  await page.addStyleTag({
    content: 'html{scrollbar-width:none} ::-webkit-scrollbar{display:none}',
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
}

test.describe('screenshots', () => {
  test.beforeAll(async () => {
    await mkdir(SHOTS, { recursive: true });
  });

  for (const viewport of [
    { width: 1440, height: 900, suffix: '1440' },
    { width: 390, height: 844, suffix: '390' },
  ]) {
    test.describe(`at ${viewport.width}`, () => {
      test.use({ viewport: { width: viewport.width, height: viewport.height } });

      test(`capture ${viewport.suffix}`, async ({ page }) => {
        const suffix = viewport.suffix;

        await page.goto('/tools/');
        await settle(page);
        await page.screenshot({ path: `${SHOTS}/hub-${suffix}.png`, fullPage: true });

        await page.goto('/image/');
        await settle(page);
        await page.screenshot({ path: `${SHOTS}/image-index-${suffix}.png`, fullPage: true });

        const jpeg = await makeJpeg(page, 1200, 800, 0.9);

        await page.goto('/image/compress');
        await hydrate(page);
        await page.locator('.dropzone input[type=file]').setInputFiles({ name: 'sample.jpg', mimeType: 'image/jpeg', buffer: jpeg });
        await page.locator('#compress-quality').fill('60');
        await page.getByRole('button', { name: /Download sample-compressed\.jpg/ }).waitFor({ state: 'visible' });
        await page.waitForFunction(() => {
          const button = document.querySelector('button[aria-label^="Download sample-compressed"]');
          return button instanceof HTMLButtonElement && !button.disabled;
        });
        await settle(page);
        await page.screenshot({ path: `${SHOTS}/compress-${suffix}.png`, fullPage: true });

        await page.goto('/image/resize');
        await hydrate(page);
        await page.locator('.dropzone input[type=file]').setInputFiles({ name: 'sample.jpg', mimeType: 'image/jpeg', buffer: jpeg });
        await page.getByRole('button', { name: 'Percent' }).click();
        const resizeSlider = page.locator('#resize-percent');
        await resizeSlider.fill('75');
        // Keyboard input puts the range in :focus-visible so the thumb ring is captured.
        await resizeSlider.press('ArrowRight');
        await resizeSlider.press('ArrowLeft');
        await page.waitForFunction(() => {
          const button = document.querySelector('button[aria-label^="Download sample-900x600"]');
          return button instanceof HTMLButtonElement && !button.disabled;
        });
        await settle(page);
        await page.screenshot({ path: `${SHOTS}/resize-${suffix}.png`, fullPage: true });

        await page.goto('/image/crop');
        await hydrate(page);
        await page.locator('.dropzone input[type=file]').setInputFiles({ name: 'sample.jpg', mimeType: 'image/jpeg', buffer: jpeg });
        await page.locator('#crop-ratio').selectOption('1:1');
        await page.waitForFunction(() => {
          const button = document.querySelector('button[aria-label^="Download sample-crop"]');
          return button instanceof HTMLButtonElement && !button.disabled;
        });
        await settle(page);
        await page.screenshot({ path: `${SHOTS}/crop-${suffix}.png`, fullPage: true });

        const withExif = appendExif(jpeg);
        await page.goto('/image/metadata');
        await hydrate(page);
        await page.locator('.dropzone input[type=file]').setInputFiles({ name: 'sample.jpg', mimeType: 'image/jpeg', buffer: withExif });
        await page.getByText('Location data found').waitFor({ state: 'visible' });
        await settle(page);
        await page.screenshot({ path: `${SHOTS}/metadata-${suffix}.png`, fullPage: true });

        await page.goto('/images/batch');
        await hydrate(page);
        await page.locator('.dropzone input[type=file]').setInputFiles([
          { name: 'sample-01.jpg', mimeType: 'image/jpeg', buffer: jpeg },
          { name: 'sample-02.jpg', mimeType: 'image/jpeg', buffer: jpeg },
          { name: 'sample-03.jpg', mimeType: 'image/jpeg', buffer: jpeg },
        ]);
        await page.getByRole('button', { name: /Convert 3 files/ }).click();
        await page.waitForFunction(() => {
          const button = document.querySelector('button[aria-label^="Download ZIP"]');
          return button instanceof HTMLButtonElement && !button.disabled;
        });
        await settle(page);
        await page.screenshot({ path: `${SHOTS}/batch-${suffix}.png`, fullPage: true });

        await page.goto('/pdf/merge');
        await hydrate(page);
        await page.locator('.dropzone input[type=file]').setInputFiles([
          { name: 'alpha.pdf', mimeType: 'application/pdf', buffer: await makePdf({ pages: 3 }) },
          { name: 'beta.pdf', mimeType: 'application/pdf', buffer: await makePdf({ pages: 2 }) },
        ]);
        await page.getByRole('button', { name: /Merge 2 PDFs/ }).click();
        await page.waitForFunction(() => {
          const button = document.querySelector('button[aria-label^="Download PDF alpha-merged"]');
          return button instanceof HTMLButtonElement && !button.disabled;
        });
        await settle(page);
        await page.screenshot({ path: `${SHOTS}/pdf-merge-${suffix}.png`, fullPage: true });

        await page.goto('/word/docx-to-markdown');
        await hydrate(page);
        await page.locator('.dropzone input[type=file]').setInputFiles({
          name: 'report.docx',
          mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          buffer: makeDocx(),
        });
        await page.locator('#docx-output').waitFor({ state: 'visible' });
        await settle(page);
        await page.screenshot({ path: `${SHOTS}/word-markdown-${suffix}.png`, fullPage: true });
      });
    });
  }
});
