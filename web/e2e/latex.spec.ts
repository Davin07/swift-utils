import { expect, test, type Page } from '@playwright/test';

async function hydrated(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('astro-island')).every((island) => !island.hasAttribute('ssr')),
  );
  await expect(page.locator('#latex-source')).toBeVisible();
}

async function openEditor(page: Page): Promise<void> {
  await page.goto('/latex/editor');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await hydrated(page);
}

test.beforeEach(async ({ page }) => {
  await openEditor(page);
});

test('load: the default template renders a formula and a title, with no external requests', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') external.push(request.url());
  });

  await page.reload();
  await hydrated(page);
  await expect(page.locator('[data-latex-editor]')).toBeVisible();
  await expect(page.locator('.latex-paper .katex').first()).toBeVisible();
  const title = page.locator('.latex-paper .latex-title');
  await expect(title).toBeVisible();
  await expect(page.locator('.latex-paper')).toContainText(await title.innerText());
  await expect(page.getByTestId('latex-status')).toContainText('Compiled');
  await expect(page.getByTestId('latex-status')).toContainText('ms');
  expect(external).toEqual([]);
});

test('typing a section and inline math updates the preview and the outline', async ({ page }) => {
  const source = page.locator('#latex-source');

  await source.fill(
    '\\documentclass{article}\n\\title{Identity check}\n\\author{SwiftUtils}\n\\begin{document}\n\\maketitle\n\\section{Results}\n\nThe identity $a^2+b^2=c^2$ holds.\n\\end{document}\n',
  );

  await expect(page.locator('.latex-paper .latex-section', { hasText: 'Results' })).toBeVisible();
  await expect(page.locator('.latex-paper .katex').last()).toBeVisible();

  await page.getByRole('button', { name: 'Outline' }).click();
  const outline = page.locator('[aria-label="Document outline"]');
  await expect(outline).toBeVisible();
  await expect(outline.getByRole('button', { name: /Results/ })).toBeVisible();
  await expect(outline.getByRole('button', { name: /Line \d+/ })).toBeVisible();
});

test('invalid math and an unclosed environment surface a clickable diagnostic', async ({ page }) => {
  const source = page.locator('#latex-source');
  await source.fill(
    '\\documentclass{article}\n\\begin{document}\n$\\frac{1}{$\n\\begin{itemize}\n\\item Never closed\n\\end{document}\n',
  );

  const diagnostic = page.locator('.latex-diagnostic').first();
  await expect(diagnostic).toBeVisible();
  await expect(diagnostic).toContainText(/Line \d+ ·/);

  await diagnostic.click();
  await expect(source).toBeFocused();
  await expect(page.getByTestId('latex-status')).toBeVisible();
});

test('the template select replaces the source, and snippets insert valid LaTeX', async ({ page }) => {
  const source = page.locator('#latex-source');
  const initial = await source.inputValue();

  await source.focus();
  await source.press('Control+End');
  await page.getByRole('button', { name: 'Section', exact: true }).click();
  await expect(source).toHaveValue(/\\section\{/);

  const templateSelect = page.getByLabel('Template');
  await templateSelect.selectOption({ index: 1 });
  const templated = await source.inputValue();
  expect(templated).not.toBe(initial);
  expect(templated).toContain('\\documentclass');
});

test('Download .tex yields a .tex file', async ({ page }) => {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download .tex' }).click(),
  ]);
  expect(download.suggestedFilename().endsWith('.tex')).toBe(true);
});

test('importing a .tex file replaces the source', async ({ page }) => {
  const source = page.locator('#latex-source');
  await page.locator('input[type="file"][aria-label="Import .tex file"]').setInputFiles({
    name: 'imported.tex',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      '\\documentclass{article}\n\\begin{document}\n\\section{Imported marker}\nImported body.\n\\end{document}\n',
      'utf-8',
    ),
  });

  await expect(source).toHaveValue(/Imported marker/);
  await expect(page.locator('.latex-paper')).toContainText('Imported marker');
});

test('the source autosaves and survives a reload', async ({ page }) => {
  const source = page.locator('#latex-source');
  const initial = await source.inputValue();
  await source.fill(`${initial}\n\nAutosave marker sentence.\n`);

  await expect(page.locator('.latex-save')).toContainText('Saved locally');

  await page.reload();
  await hydrated(page);
  await expect(page.locator('#latex-source')).toHaveValue(/Autosave marker sentence\./);
});

test('mobile: the pane toggle switches panes with no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await hydrated(page);

  const editor = page.locator('[data-latex-editor]');
  await expect(editor).toHaveAttribute('data-mobile-pane', 'source');
  await expect(page.locator('.latex-source-panel')).toBeVisible();

  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(editor).toHaveAttribute('data-mobile-pane', 'preview');
  await expect(page.locator('.latex-preview-panel')).toBeVisible();
  await expect(page.locator('.latex-paper .katex').first()).toBeVisible();

  await page.getByRole('button', { name: 'Source', exact: true }).click();
  await expect(editor).toHaveAttribute('data-mobile-pane', 'source');
  await expect(page.locator('.latex-source-panel')).toBeVisible();

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);
});

test('wide screens use the viewport for the panes and paper instead of the centered page cap', async ({ page }) => {
  await page.setViewportSize({ width: 2400, height: 1200 });
  await page.reload();
  await hydrated(page);

  const metrics = await page.evaluate(() => {
    const editor = document.querySelector('[data-latex-editor]')!.getBoundingClientRect();
    const source = document.querySelector('.latex-source-panel')!.getBoundingClientRect();
    const paper = document.querySelector('.latex-paper')!.getBoundingClientRect();
    return {
      viewport: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      left: editor.left,
      right: window.innerWidth - editor.right,
      editorWidth: editor.width,
      sourceWidth: source.width,
      paperWidth: paper.width,
    };
  });

  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.viewport + 1);
  expect(metrics.left).toBeLessThanOrEqual(48);
  expect(metrics.right).toBeLessThanOrEqual(48);
  expect(metrics.editorWidth).toBeGreaterThan(2200);
  expect(metrics.sourceWidth).toBeGreaterThan(1050);
  expect(metrics.paperWidth).toBeGreaterThan(1000);
});
