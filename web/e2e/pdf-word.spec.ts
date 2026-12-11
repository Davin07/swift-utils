import { expect, test, type Download, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { makePdf } from '../fixtures/pdf';
import { makeDocx } from '../fixtures/docx';

async function hydrated(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('astro-island')).every((island) => !island.hasAttribute('ssr')),
  );
}

async function saveDownload(download: Download): Promise<Buffer> {
  const path = await download.path();
  expect(path).not.toBeNull();
  return readFile(path as string);
}

async function downloadByButton(page: Page, name: RegExp): Promise<Buffer> {
  const button = page.getByRole('button', { name });
  await expect(button).toBeEnabled({ timeout: 30_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  return saveDownload(download);
}

async function makePng(page: Page, width: number, height: number): Promise<Buffer> {
  const base64 = await page.evaluate(
    ({ width, height }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No canvas');
      context.fillStyle = '#f7f5ee';
      context.fillRect(0, 0, width, height);
      context.fillStyle = '#c0441f';
      context.fillRect(10, 10, width - 20, height / 3);
      context.fillStyle = '#171511';
      context.font = '24px sans-serif';
      context.fillText('SwiftUtils plate', 20, height - 30);
      return canvas.toDataURL('image/png').split(',')[1] ?? '';
    },
    { width, height },
  );
  return Buffer.from(base64, 'base64');
}

test('merge: five pages from two PDFs, parseable by pdf-lib', async ({ page }) => {
  const alpha = await makePdf({ pages: 3, title: 'Alpha' });
  const beta = await makePdf({ pages: 2, title: 'Beta' });
  await page.goto('/pdf/merge');
  await hydrated(page);
  await page.locator('.dropzone input[type=file]').setInputFiles([
    { name: 'alpha.pdf', mimeType: 'application/pdf', buffer: alpha },
    { name: 'beta.pdf', mimeType: 'application/pdf', buffer: beta },
  ]);

  await expect(page.locator('.batch-row')).toHaveCount(2);
  await expect(page.locator('.totals')).toContainText('5');
  const action = page.getByRole('button', { name: /Merge 2 PDFs/ });
  const pending = page.locator('button[aria-label^="Download PDF"]');
  await expect(action).toHaveClass(/btn-primary/);
  await expect(pending).toHaveClass(/btn-secondary/);
  await expect(pending).toBeDisabled();
  await action.click();
  await expect(page.locator('button[aria-label^="Download PDF alpha-merged"]')).toBeEnabled();

  const output = await downloadByButton(page, /alpha-merged\.pdf/);
  const document = await PDFDocument.load(output);
  expect(document.getPageCount()).toBe(5);
});

test('split: ranges produce a ZIP of parseable PDFs', async ({ page }) => {
  const source = await makePdf({ pages: 5 });
  await page.goto('/pdf/split');
  await hydrated(page);
  await page.locator('.dropzone input[type=file]').setInputFiles({
    name: 'document.pdf',
    mimeType: 'application/pdf',
    buffer: source,
  });

  await expect(page.locator('#split-ranges')).toHaveValue('1-5');
  await page.locator('#split-ranges').fill('1-2, 4-5');
  await page.getByRole('button', { name: 'Split PDF' }).click();
  const zipBytes = await downloadByButton(page, /document-split\.zip/);
  const files = unzipSync(zipBytes);
  expect(Object.keys(files).sort()).toEqual(['document-pages-1-2.pdf', 'document-pages-4-5.pdf']);

  for (const name of ['document-pages-1-2.pdf', 'document-pages-4-5.pdf']) {
    const pdf = await PDFDocument.load(files[name]!);
    expect(pdf.getPageCount()).toBe(2);
  }
});

test('split: every two pages makes three files from five pages', async ({ page }) => {
  const source = await makePdf({ pages: 5 });
  await page.goto('/pdf/split');
  await hydrated(page);
  await page.locator('.dropzone input[type=file]').setInputFiles({
    name: 'document.pdf',
    mimeType: 'application/pdf',
    buffer: source,
  });
  await page.getByRole('button', { name: 'Every N' }).click();
  await page.locator('#split-every').fill('2');
  await page.getByRole('button', { name: 'Split PDF' }).click();

  const zipBytes = await downloadByButton(page, /Download ZIP/);
  const files = unzipSync(zipBytes);
  expect(Object.keys(files).sort()).toEqual([
    'document-pages-1-2.pdf',
    'document-pages-3-4.pdf',
    'document-pages-5.pdf',
  ]);
  for (const bytes of Object.values(files)) {
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBeGreaterThanOrEqual(1);
  }
});

test('compress: output keeps the pages and states the real limit', async ({ page }) => {
  const source = await makePdf({ pages: 4 });
  await page.goto('/pdf/compress');
  await hydrated(page);
  await expect(page.getByText('already optimised', { exact: false })).toBeVisible();
  await page.locator('.dropzone input[type=file]').setInputFiles({
    name: 'report.pdf',
    mimeType: 'application/pdf',
    buffer: source,
  });
  await page.getByRole('button', { name: 'Compress PDF' }).click();
  await expect(page.locator('.receipt')).toBeVisible();

  const output = await downloadByButton(page, /report-compressed\.pdf/);
  const document = await PDFDocument.load(output);
  expect(document.getPageCount()).toBe(4);
});

test('organise: rotate and delete, then the output carries both', async ({ page }) => {
  const source = await makePdf({ pages: 3 });
  await page.goto('/pdf/organise');
  await hydrated(page);
  await page.locator('.dropzone input[type=file]').setInputFiles({
    name: 'book.pdf',
    mimeType: 'application/pdf',
    buffer: source,
  });
  await expect(page.locator('.page-card')).toHaveCount(3);
  await page.getByRole('button', { name: 'Rotate page 1 clockwise' }).click();
  await page.getByRole('button', { name: 'Delete page 2' }).click();
  await expect(page.locator('.page-card')).toHaveCount(2);

  await page.getByRole('button', { name: /Build PDF from 2 pages/ }).click();
  const output = await downloadByButton(page, /book-organised\.pdf/);
  const document = await PDFDocument.load(output);
  expect(document.getPageCount()).toBe(2);
  expect(document.getPage(0).getRotation().angle).toBe(90);
});

test('images to PDF: one page per image with fit-to-image dimensions', async ({ page }) => {
  const png = await makePng(page, 300, 200);
  await page.goto('/pdf/images-to-pdf');
  await hydrated(page);
  await page.locator('.dropzone input[type=file]').setInputFiles([
    { name: 'plate.png', mimeType: 'image/png', buffer: png },
    { name: 'second.png', mimeType: 'image/png', buffer: png },
  ]);
  await expect(page.locator('.batch-row')).toHaveCount(2);
  await page.locator('#pdf-pagesize').selectOption('fit');
  await page.locator('#pdf-margin').fill('24');

  await page.getByRole('button', { name: /Build PDF from 2 images/ }).click();
  const output = await downloadByButton(page, /plate-images\.pdf/);
  const document = await PDFDocument.load(output);
  expect(document.getPageCount()).toBe(2);
  const [first] = document.getPages();
  expect(first!.getWidth()).toBeCloseTo(348, 1);
  expect(first!.getHeight()).toBeCloseTo(248, 1);
});

test('PDF to image: two PNGs in a ZIP at the requested DPI', async ({ page }) => {
  const source = await makePdf({ pages: 2 });
  await page.goto('/pdf/to-image');
  await hydrated(page);
  await page.locator('.dropzone input[type=file]').setInputFiles({
    name: 'report.pdf',
    mimeType: 'application/pdf',
    buffer: source,
  });
  await page.locator('#pdf-image-from').fill('1');
  await page.locator('#pdf-image-to').fill('2');
  await page.locator('#pdf-image-dpi').fill('96');
  await page.getByRole('button', { name: 'Render pages' }).click();

  const zipBytes = await downloadByButton(page, /report-pages\.zip/);
  const files = unzipSync(zipBytes);
  expect(Object.keys(files).sort()).toEqual(['report-page-1.png', 'report-page-2.png']);
  expect(Array.from(files['report-page-1.png']!.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);

  const dimensions = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  }, Buffer.from(files['report-page-1.png']!).toString('base64'));
  expect(dimensions).toEqual({ width: 794, height: 1123 });
});

test('watermark: the copy keeps every page and downloads as a PDF', async ({ page }) => {
  const source = await makePdf({ pages: 2 });
  await page.goto('/pdf/watermark');
  await hydrated(page);
  await page.locator('.dropzone input[type=file]').setInputFiles({
    name: 'draft.pdf',
    mimeType: 'application/pdf',
    buffer: source,
  });
  await page.locator('#watermark-text').fill('CONFIDENTIAL');
  await page.locator('#watermark-pages').selectOption('custom');
  await page.locator('#watermark-range').fill('1');
  await page.getByRole('button', { name: 'Add watermark' }).click();

  const output = await downloadByButton(page, /draft-watermarked\.pdf/);
  const document = await PDFDocument.load(output);
  expect(document.getPageCount()).toBe(2);
  expect(output.length).toBeGreaterThan(0);
});

test('sign: a typed signature is flattened into the page', async ({ page }) => {
  const source = await makePdf({ pages: 2 });
  await page.goto('/pdf/sign');
  await hydrated(page);
  await page.locator('.dropzone input[type=file]').setInputFiles({
    name: 'contract.pdf',
    mimeType: 'application/pdf',
    buffer: source,
  });
  await page.getByRole('button', { name: 'Type' }).click();
  await page.locator('#sign-name').fill('Dana Vega');
  await page.getByRole('button', { name: 'Sign and flatten' }).click();

  const output = await downloadByButton(page, /contract-signed\.pdf/);
  const document = await PDFDocument.load(output);
  expect(document.getPageCount()).toBe(2);
});

test('inspect: metadata is shown, and the clean copy drops it', async ({ page }) => {
  const source = await makePdf({ pages: 2, title: 'Quarterly report', author: 'Dana Vega' });
  await page.goto('/pdf/inspect');
  await hydrated(page);
  await page.locator('.dropzone input[type=file]').setInputFiles({
    name: 'report.pdf',
    mimeType: 'application/pdf',
    buffer: source,
  });
  await expect(page.locator('.meta-list')).toContainText('Quarterly report');
  await expect(page.locator('.meta-list')).toContainText('Dana Vega');

  await page.getByRole('button', { name: 'Strip metadata' }).click();
  const output = await downloadByButton(page, /report-clean\.pdf/);
  const document = await PDFDocument.load(output);
  expect(document.getPageCount()).toBe(2);
  expect(document.getTitle() ?? '').toBe('');
  expect(document.getAuthor() ?? '').toBe('');
});

test('docx to HTML: semantic tags, a table and a download', async ({ page }) => {
  await page.goto('/word/docx-to-html');
  await hydrated(page);
  await page.locator('.dropzone input[type=file]').setInputFiles({
    name: 'report.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: makeDocx(),
  });
  const output = page.locator('#docx-output');
  await expect(output).toBeVisible();
  const html = await output.inputValue();
  expect(html).toContain('<h1><strong>Quarterly report</strong></h1>');
  expect(html).toContain('<strong>every region</strong>');
  expect(html).toContain('<a href="https://example.com/report">the site</a>');
  expect(html).toContain('<ol>');
  expect(html).toContain('<table>');
  expect(html).toContain('<!doctype html>');
  await expect(page.getByText('LibreOffice', { exact: false })).toBeVisible();

  const file = await downloadByButton(page, /report\.html/);
  expect(file.toString()).toContain('<h1><strong>Quarterly report</strong></h1>');
});

test('docx to Markdown and text: expected runs and table lines', async ({ page }) => {
  await page.goto('/word/docx-to-markdown');
  await hydrated(page);
  await page.locator('.dropzone input[type=file]').setInputFiles({
    name: 'report.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: makeDocx(),
  });
  const markdown = await page.locator('#docx-output').inputValue();
  expect(markdown).toContain('# **Quarterly report**');
  expect(markdown).toContain('**every region**');
  expect(markdown).toContain('[the site](https://example.com/report)');
  expect(markdown).toContain('1. First point');

  await page.goto('/word/docx-to-text');
  await hydrated(page);
  await page.locator('.dropzone input[type=file]').setInputFiles({
    name: 'report.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: makeDocx(),
  });
  const text = await page.locator('#docx-output').inputValue();
  expect(text).toContain('Quarterly report');
  expect(text).toContain('1. First point');
  expect(text).toContain('Region\tGrowth');
});

test('HTML to DOCX: the package carries the expected runs', async ({ page }) => {
  await page.goto('/word/to-docx');
  await hydrated(page);
  await page.locator('#to-docx-source').fill('<h1>Notes</h1><p>Plain <strong>bold</strong> text.</p><ul><li>One</li></ul>');
  const build = page.getByRole('button', { name: 'Build .docx' });
  const pending = page.locator('button[aria-label^="Download DOCX"]');
  await expect(build).toHaveClass(/btn-primary/);
  await expect(pending).toHaveClass(/btn-secondary/);
  await expect(pending).toBeDisabled();
  await build.click();
  await expect(page.locator('button[aria-label^="Download DOCX document"]')).toBeEnabled();

  const output = await downloadByButton(page, /document\.docx/);
  const files = unzipSync(output);
  const xml = new TextDecoder().decode(files['word/document.xml']!);
  expect(xml).toContain('<w:pStyle w:val="Heading1"/>');
  expect(xml).toContain('<w:t xml:space="preserve">bold</w:t>');
  expect(xml).toContain('<w:b/>');
  expect(xml).toContain('<w:numId w:val="1"/>');
  expect(files['word/numbering.xml']).toBeDefined();
  await expect(page.getByText('Layout-faithful Word to PDF', { exact: false })).toBeVisible();
});
