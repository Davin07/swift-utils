import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { appendExif, buildExifSegment } from '../fixtures/exif';
import { hasExifPayload } from '../src/lib/jpeg';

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

async function decodeDimensions(page: Page, buffer: Buffer): Promise<{ width: number; height: number }> {
  return page.evaluate(async (base64) => {
    const response = await fetch(`data:image/jpeg;base64,${base64}`);
    const blob = await response.blob();
    const bitmap = await createImageBitmap(blob);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  }, buffer.toString('base64'));
}

test('compress: output is smaller and keeps the filename', async ({ page }) => {
  const original = await makeJpeg(page, 1200, 800, 0.92);
  await page.goto('/image/compress');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sample.jpg',
    mimeType: 'image/jpeg',
    buffer: original,
  });

  await expect(page.locator('.receipt')).toBeVisible();
  await page.locator('#compress-quality').fill('20');

  const downloadButton = page.getByRole('button', { name: /Download sample-compressed\.jpg/ });
  await expect(downloadButton).toBeEnabled({ timeout: 20_000 });

  const [download] = await Promise.all([page.waitForEvent('download'), downloadButton.click()]);
  const outputPath = await download.path();
  expect(outputPath).not.toBeNull();
  const output = await readFile(outputPath as string);

  expect(download.suggestedFilename()).toBe('sample-compressed.jpg');
  expect(output.length).toBeLessThan(original.length);
});

test('convert: HEIC is refused with a reason', async ({ page }) => {
  await page.goto('/image/convert');
  await page.locator('.dropzone input[type=file]').setInputFiles({
    name: 'IMG_0001.heic',
    mimeType: 'image/heic',
    buffer: Buffer.from('not a real heic'),
  });

  await expect(page.getByText('HEIC and HEIF photos are not supported', { exact: false })).toBeVisible();
});

test('resize: percent mode downloads 600 x 400', async ({ page }) => {
  const original = await makeJpeg(page, 1200, 800, 0.9);
  await page.goto('/image/resize');
  await page.locator('.dropzone input[type=file]').setInputFiles({
    name: 'sample.jpg',
    mimeType: 'image/jpeg',
    buffer: original,
  });

  await page.getByRole('button', { name: 'Percent' }).click();
  const slider = page.locator('#resize-percent');
  await slider.fill('50');
  await slider.focus();
  expect(await slider.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe('none');

  const downloadButton = page.getByRole('button', { name: /Download sample-600x400\.jpg/ });
  await expect(downloadButton).toBeEnabled({ timeout: 20_000 });

  const [download] = await Promise.all([page.waitForEvent('download'), downloadButton.click()]);
  const outputPath = await download.path();
  expect(outputPath).not.toBeNull();
  const output = await readFile(outputPath as string);

  const size = await decodeDimensions(page, output);
  expect(size).toEqual({ width: 600, height: 400 });
  expect(output.length).not.toBe(original.length);
});

test('batch: one ZIP holds every converted file', async ({ page }) => {
  const jpeg = await makeJpeg(page, 800, 600, 0.9);
  await page.goto('/images/batch');
  await page.waitForFunction(() => {
    const island = document.querySelector('astro-island');
    return island !== null && !island.hasAttribute('ssr');
  });
  await page.locator('.dropzone input[type=file]').setInputFiles([
    { name: 'one.jpg', mimeType: 'image/jpeg', buffer: jpeg },
    { name: 'two.jpg', mimeType: 'image/jpeg', buffer: jpeg },
  ]);

  await page.getByRole('button', { name: /Convert 2 files/ }).click();
  const downloadButton = page.getByRole('button', { name: /Download ZIP/ });
  await expect(downloadButton).toBeEnabled({ timeout: 20_000 });

  const [download] = await Promise.all([page.waitForEvent('download'), downloadButton.click()]);
  const outputPath = await download.path();
  expect(outputPath).not.toBeNull();
  const output = await readFile(outputPath as string);

  expect(download.suggestedFilename()).toMatch(/^swiftutils-batch-\d{4}-\d{2}-\d{2}\.zip$/);
  expect(Array.from(output.subarray(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
});

test('crop: a 1:1 crop downloads at 800 x 800', async ({ page }) => {
  const original = await makeJpeg(page, 1200, 800, 0.9);
  await page.goto('/image/crop');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sample.jpg',
    mimeType: 'image/jpeg',
    buffer: original,
  });

  await expect(page.locator('.crop-box')).toBeVisible();
  await page.locator('#crop-ratio').selectOption('1:1');

  const cropBox = page.locator('.crop-box');
  await cropBox.focus();
  const beforeLeft = await cropBox.evaluate((element) => element.getAttribute('style'));
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(50);
  const afterLeft = await cropBox.evaluate((element) => element.getAttribute('style'));
  expect(afterLeft).not.toBe(beforeLeft);

  const downloadButton = page.getByRole('button', { name: /Download sample-crop\.jpg/ });
  await expect(downloadButton).toBeEnabled({ timeout: 20_000 });

  const [download] = await Promise.all([page.waitForEvent('download'), downloadButton.click()]);
  const outputPath = await download.path();
  expect(outputPath).not.toBeNull();
  const output = await readFile(outputPath as string);

  const size = await decodeDimensions(page, output);
  expect(size).toEqual({ width: 800, height: 800 });
  expect(output.length).not.toBe(original.length);
  expect(output.length).toBeLessThan(original.length);
});

test('compress: a 1080p encode finishes quickly', async ({ page }) => {
  const original = await makeJpeg(page, 1920, 1080, 0.92);
  await page.goto('/image/compress');
  await page.locator('.dropzone input[type=file]').setInputFiles({
    name: 'full-hd.jpg',
    mimeType: 'image/jpeg',
    buffer: original,
  });

  const resultCell = page.locator('.receipt-cell').nth(2).locator('.receipt-value').first();
  await expect(resultCell).not.toHaveText('Pending', { timeout: 20_000 });
  const before = await resultCell.textContent();

  const started = Date.now();
  await page.locator('#compress-quality').fill('45');
  await page.waitForFunction(
    (previous) => {
      const cells = document.querySelectorAll('.receipt-cell');
      const cell = cells[2]?.querySelector('.receipt-value');
      if (!cell) return false;
      return cell.textContent !== previous && cell.textContent !== 'Pending';
    },
    before,
    { timeout: 20_000 },
  );
  const elapsed = Date.now() - started;
  console.log(`1080p JPEG re-encode: ${elapsed} ms`);
  expect(elapsed).toBeLessThan(1500);
});

test('strip: JPEG metadata is removed losslessly', async ({ page }) => {
  const original = appendExif(await makeJpeg(page, 1200, 800, 0.9));
  const segmentLength = buildExifSegment().length;
  expect(hasExifPayload(original)).toBe(true);

  await page.goto('/image/strip-metadata');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sample.jpg',
    mimeType: 'image/jpeg',
    buffer: original,
  });

  await expect(page.getByText('EXIF still present: no.')).toBeVisible({ timeout: 20_000 });
  const downloadButton = page.getByRole('button', { name: /Download sample-stripped\.jpg/ });
  await expect(downloadButton).toBeEnabled();

  const [download] = await Promise.all([page.waitForEvent('download'), downloadButton.click()]);
  const outputPath = await download.path();
  expect(outputPath).not.toBeNull();
  const output = await readFile(outputPath as string);

  expect(output.length).toBe(original.length - segmentLength);
  expect(hasExifPayload(output)).toBe(false);
});
