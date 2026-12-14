import { expect, test, type Page } from '@playwright/test';

const THEME_KEY = 'swiftutils:theme';
const FAVORITES_KEY = 'swiftutils:favorites';
const LIGHT_THEME_COLOR = '#f0f4f9';
const DARK_THEME_COLOR = '#0f141b';

type ContrastSample = {
  selector: string;
  ratio: number;
  fgLuminance: number;
  bgLuminance: number;
  fgColor: string;
  bgColor: string;
  backgroundSource: string;
  text: string;
};

async function seedStorage(page: Page, entries: Record<string, string>): Promise<void> {
  await page.addInitScript((values) => {
    try {
      for (const [key, value] of Object.entries(values)) {
        window.localStorage.setItem(key, value);
      }
    } catch {
      /* Storage can be disabled; the assertions still check the rendered theme. */
    }
  }, entries);
}

async function storedTheme(page: Page): Promise<string | null> {
  return page.evaluate((key) => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }, THEME_KEY);
}

async function readInitialTheme(page: Page): Promise<{ theme: string | null; meta: string | null }> {
  return page.evaluate(() => ({
    theme: document.documentElement.getAttribute('data-theme'),
    meta: document.querySelector('meta[name="theme-color"]')?.getAttribute('content') ?? null,
  }));
}

async function waitForHydration(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const islands = Array.from(document.querySelectorAll('astro-island'));
    return islands.length > 0 && islands.every((island) => !island.hasAttribute('ssr'));
  });
}

async function waitForLatexEditor(page: Page): Promise<void> {
  await waitForHydration(page);
  await expect(page.locator('#latex-source')).toBeVisible();
  await expect(page.locator('.latex-paper .latex-title').first()).toBeVisible();
  await expect(page.locator('.latex-paper p').first()).toBeVisible();
}

/**
 * Measures WCAG contrast in the page. Finds the first visible element matching
 * `selector`, reads its computed text color, then walks up painted backgrounds
 * (alpha > 0.05) and composites any translucent layers over the ancestor stack
 * so tinted icon wells and translucent fills report their rendered background.
 */
async function contrast(page: Page, selector: string): Promise<ContrastSample> {
  return page.evaluate((targetSelector) => {
    type Rgba = { r: number; g: number; b: number; a: number };

    const isVisible = (element: Element): boolean => {
      const style = window.getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return false;
      if (Number.parseFloat(style.opacity) === 0) return false;
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      return element.getClientRects().length > 0;
    };

    const element = Array.from(document.querySelectorAll(targetSelector)).find((candidate) => isVisible(candidate));
    if (!element) {
      throw new Error(`No visible element matches selector: ${targetSelector}`);
    }

    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
      throw new Error('Could not create a 2D canvas context to convert CSS colors');
    }

    const parseColor = (value: string): Rgba => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = 'rgba(0, 0, 0, 0)';
      context.fillStyle = value;
      context.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0, alpha = 0] = context.getImageData(0, 0, 1, 1).data;
      return { r, g, b, a: alpha / 255 };
    };

    const blendOver = (top: Rgba, bottom: Rgba): Rgba => {
      const alpha = top.a + bottom.a * (1 - top.a);
      if (alpha <= 0) return { r: 0, g: 0, b: 0, a: 0 };
      return {
        r: (top.r * top.a + bottom.r * bottom.a * (1 - top.a)) / alpha,
        g: (top.g * top.a + bottom.g * bottom.a * (1 - top.a)) / alpha,
        b: (top.b * top.a + bottom.b * bottom.a * (1 - top.a)) / alpha,
        a: alpha,
      };
    };

    const describe = (node: Element): string => {
      const tag = node.tagName.toLowerCase();
      const id = node.id ? `#${node.id}` : '';
      const classes = (node.getAttribute('class') ?? '')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((name) => `.${name}`)
        .join('');
      return `${tag}${id}${classes}`;
    };

    const layers: Array<{ color: Rgba; source: string }> = [];
    let node: Element | null = element;
    while (node) {
      const background = parseColor(window.getComputedStyle(node).backgroundColor);
      if (background.a > 0.05) {
        layers.push({ color: background, source: describe(node) });
        if (background.a >= 0.995) break;
      }
      node = node.parentElement;
    }

    if (layers.length === 0) {
      const fallbackElement = document.body ?? document.documentElement;
      const fallback = parseColor(window.getComputedStyle(fallbackElement).backgroundColor);
      if (fallback.a > 0.05) {
        layers.push({ color: fallback, source: `${describe(fallbackElement)} (fallback)` });
      } else {
        layers.push({ color: { r: 255, g: 255, b: 255, a: 1 }, source: 'white (fallback)' });
      }
    }

    let background: Rgba = { r: 255, g: 255, b: 255, a: 1 };
    for (let index = layers.length - 1; index >= 0; index -= 1) {
      const layer = layers[index];
      if (layer) background = blendOver(layer.color, background);
    }

    const foreground = parseColor(window.getComputedStyle(element).color);
    const effectiveForeground = foreground.a < 0.995 ? blendOver(foreground, background) : foreground;

    const toLinear = (channel: number): number => {
      const value = channel / 255;
      return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
    };
    const luminance = (color: Rgba): number =>
      0.2126 * toLinear(color.r) + 0.7152 * toLinear(color.g) + 0.0722 * toLinear(color.b);
    const formatColor = (color: Rgba): string =>
      `rgb(${Math.round(color.r)} ${Math.round(color.g)} ${Math.round(color.b)}${
        color.a < 0.995 ? ` / ${color.a.toFixed(2)}` : ''
      })`;

    const fgLuminance = luminance(effectiveForeground);
    const bgLuminance = luminance(background);
    const lighter = Math.max(fgLuminance, bgLuminance);
    const darker = Math.min(fgLuminance, bgLuminance);

    const rawText =
      element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement
        ? element.value || element.getAttribute('placeholder') || ''
        : element.textContent ?? '';
    const text = rawText.replace(/\s+/g, ' ').trim().slice(0, 60);

    return {
      selector: targetSelector,
      ratio: (lighter + 0.05) / (darker + 0.05),
      fgLuminance,
      bgLuminance,
      fgColor: formatColor(effectiveForeground),
      bgColor: formatColor(background),
      backgroundSource: layers.map((layer) => layer.source).join(' over '),
      text,
    };
  }, selector);
}

function contrastLabel(selector: string, sample: ContrastSample, context?: string): string {
  const scope = context ? `${context}: ` : '';
  const text = sample.text ? ` text "${sample.text}"` : '';
  return `${scope}${selector} contrast ${sample.ratio.toFixed(2)} (fg ${sample.fgColor} on bg ${sample.bgColor} from ${sample.backgroundSource};${text})`;
}

function backgroundLabel(selector: string, sample: ContrastSample, context?: string): string {
  const scope = context ? `${context}: ` : '';
  return `${scope}${selector} background luminance ${sample.bgLuminance.toFixed(4)} should be below 0.25 (${sample.bgColor} from ${sample.backgroundSource})`;
}

async function expectMinContrast(page: Page, selector: string, minimum: number, context?: string): Promise<void> {
  const sample = await contrast(page, selector);
  expect(sample.ratio, contrastLabel(selector, sample, context)).toBeGreaterThanOrEqual(minimum);
}

test('header theme toggle switches theme, labels, meta, storage, and survives reload and navigation without reloading', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/tools/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  const toggle = page.locator('[data-theme-toggle]');
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveClass(/\btheme-toggle\b/);
  await expect(toggle).toHaveAttribute('type', 'button');
  await expect(toggle).toHaveAttribute('aria-label', 'Switch to dark theme');
  await expect(toggle).toHaveAttribute('title', 'Switch to dark theme');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', LIGHT_THEME_COLOR);
  await expect(page.locator('.theme-icon')).toHaveCount(2);
  await expect(page.locator('.theme-icon-moon')).toBeVisible();
  await expect(page.locator('.theme-icon-sun')).toBeHidden();

  const sitsAfterAbout = await page.evaluate(() => {
    const about = document.querySelector('nav a[href="/about/"]');
    const button = document.querySelector('[data-theme-toggle]');
    if (!about || !button) return false;
    const sameNav = about.closest('nav') !== null && about.closest('nav') === button.closest('nav');
    const follows = (about.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    return sameNav && follows;
  });
  expect(sitsAfterAbout, 'theme toggle should sit in the main nav after About').toBe(true);

  await page.evaluate(() => {
    Reflect.set(window, '__swiftutilsThemeMarker', 'still-here');
  });
  await toggle.click();

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(toggle).toHaveAttribute('aria-label', 'Switch to light theme');
  await expect(toggle).toHaveAttribute('title', 'Switch to light theme');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', DARK_THEME_COLOR);
  await expect(page.locator('.theme-icon-moon')).toBeHidden();
  await expect(page.locator('.theme-icon-sun')).toBeVisible();
  expect(await storedTheme(page), 'theme preference should persist to localStorage').toBe('dark');
  expect(
    await page.evaluate(() => Reflect.get(window, '__swiftutilsThemeMarker')),
    'clicking the theme toggle must not reload the page',
  ).toBe('still-here');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', DARK_THEME_COLOR);
  await expect(page.locator('.theme-icon-moon')).toBeHidden();
  await expect(page.locator('.theme-icon-sun')).toBeVisible();
  await expect(page.locator('[data-theme-toggle]')).toHaveAttribute('aria-label', 'Switch to light theme');
  await expect(page.locator('[data-theme-toggle]')).toHaveAttribute('title', 'Switch to light theme');
  expect(await storedTheme(page), 'dark theme should survive reload').toBe('dark');

  await page.locator('nav.nav-links a[href="/about/"]').click();
  await expect(page).toHaveURL(/\/about\/?$/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', DARK_THEME_COLOR);
  await expect(page.locator('[data-theme-toggle]')).toHaveAttribute('aria-label', 'Switch to light theme');
  await expect(page.locator('.theme-icon-sun')).toBeVisible();

  await page.locator('[data-theme-toggle]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', LIGHT_THEME_COLOR);
  await expect(page.locator('[data-theme-toggle]')).toHaveAttribute('aria-label', 'Switch to dark theme');
  await expect(page.locator('[data-theme-toggle]')).toHaveAttribute('title', 'Switch to dark theme');
  await expect(page.locator('.theme-icon-moon')).toBeVisible();
  await expect(page.locator('.theme-icon-sun')).toBeHidden();
  expect(await storedTheme(page), 'light theme should persist to localStorage').toBe('light');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', LIGHT_THEME_COLOR);
  expect(await storedTheme(page), 'light theme should survive reload').toBe('light');
});

test('with no stored preference, the OS dark scheme paints dark on load', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const initial = await readInitialTheme(page);
  expect(initial.theme, 'html[data-theme] should resolve dark before first paint from the OS scheme').toBe('dark');
  expect(initial.meta, 'theme-color meta should match the dark theme before first paint').toBe(DARK_THEME_COLOR);
  await expect(page.locator('[data-theme-toggle]')).toHaveAttribute('aria-label', 'Switch to light theme');
  await expect(page.locator('.theme-icon-sun')).toBeVisible();
  expect(await storedTheme(page), 'following the OS preference should not persist a theme').toBeNull();
});

test('with no stored preference, the OS light scheme paints light on load', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const initial = await readInitialTheme(page);
  expect(initial.theme, 'html[data-theme] should resolve light before first paint from the OS scheme').toBe('light');
  expect(initial.meta, 'theme-color meta should match the light theme before first paint').toBe(LIGHT_THEME_COLOR);
  await expect(page.locator('[data-theme-toggle]')).toHaveAttribute('aria-label', 'Switch to dark theme');
  await expect(page.locator('.theme-icon-moon')).toBeVisible();
  expect(await storedTheme(page), 'following the OS preference should not persist a theme').toBeNull();
});

test('with no stored preference, the site follows live OS color-scheme changes', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', LIGHT_THEME_COLOR);
  await expect(page.locator('[data-theme-toggle]')).toHaveAttribute('aria-label', 'Switch to dark theme');
  expect(await storedTheme(page)).toBeNull();

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', DARK_THEME_COLOR);
  await expect(page.locator('[data-theme-toggle]')).toHaveAttribute('aria-label', 'Switch to light theme');
});

test('a stored light preference overrides emulated dark on load', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await seedStorage(page, { [THEME_KEY]: 'light' });
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const initial = await readInitialTheme(page);
  expect(initial.theme, 'stored light preference should win over emulated dark before first paint').toBe('light');
  expect(initial.meta).toBe(LIGHT_THEME_COLOR);
  await expect(page.locator('[data-theme-toggle]')).toHaveAttribute('aria-label', 'Switch to dark theme');
  expect(await storedTheme(page)).toBe('light');
});

test('a stored dark preference overrides emulated light on load', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await seedStorage(page, { [THEME_KEY]: 'dark' });
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const initial = await readInitialTheme(page);
  expect(initial.theme, 'stored dark preference should win over emulated light before first paint').toBe('dark');
  expect(initial.meta).toBe(DARK_THEME_COLOR);
  await expect(page.locator('[data-theme-toggle]')).toHaveAttribute('aria-label', 'Switch to light theme');
  expect(await storedTheme(page)).toBe('dark');
});

test('light theme keeps a light background and dark text', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/about/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  const body = await contrast(page, 'body');
  expect(body.bgLuminance, backgroundLabel('body', body, 'light theme')).toBeGreaterThan(0.7);
  expect(body.fgLuminance, `body text luminance should be dark in light theme (${body.fgColor})`).toBeLessThan(0.25);
  expect(body.ratio, contrastLabel('body text', body, 'light theme')).toBeGreaterThanOrEqual(7);
});

const DARK_PAGE_ROUTES = [
  '/',
  '/tools/',
  '/image/compress',
  '/pdf/merge',
  '/word/docx-to-markdown',
  '/latex/editor',
  '/about/',
] as const;

for (const route of DARK_PAGE_ROUTES) {
  test(`dark theme: ${route} keeps h1 and body text visible and legible`, async ({ page }) => {
    await seedStorage(page, { [THEME_KEY]: 'dark' });
    await page.goto(route);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    if (route === '/tools/') await waitForHydration(page);
    if (route === '/latex/editor') await waitForLatexEditor(page);

    await expect(page.locator('h1').first()).toBeVisible();
    const heading = await contrast(page, 'h1');
    expect(heading.ratio, contrastLabel('h1', heading, route)).toBeGreaterThanOrEqual(4.5);

    const body = await contrast(page, 'body');
    expect(body.ratio, contrastLabel('body text', body, route)).toBeGreaterThanOrEqual(7);
    expect(body.bgLuminance, backgroundLabel('body', body, route)).toBeLessThan(0.25);
  });
}

test('dark theme: tools hub ledger, chips, search and controls stay legible', async ({ page }) => {
  await seedStorage(page, {
    [THEME_KEY]: 'dark',
    [FAVORITES_KEY]: JSON.stringify(['compress']),
  });
  await page.goto('/tools/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await waitForHydration(page);
  await expect(page.locator('.chip').first()).toBeVisible();

  await expectMinContrast(page, '.ledger-blurb', 4.5, '/tools/');
  await expectMinContrast(page, '.ledger-name', 4.5, '/tools/');
  await expectMinContrast(page, '.ledger-count', 4.5, '/tools/');
  await expectMinContrast(page, '.chip', 4.5, '/tools/');
  await expectMinContrast(page, '.search-box input', 4.5, '/tools/');

  // Secondary controls and form fields only exist in some hub states; check them when visible.
  for (const selector of ['.btn-secondary', '.input', 'select']) {
    if ((await page.locator(`${selector}:visible`).count()) > 0) {
      await expectMinContrast(page, selector, 4.5, `/tools/ ${selector}`);
    }
  }
});

test('dark theme: image compress workbench, dropzone and primary button stay legible', async ({ page }) => {
  await seedStorage(page, { [THEME_KEY]: 'dark' });
  await page.goto('/image/compress');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.dropzone').first()).toBeVisible();

  await expectMinContrast(page, '.tool-lede', 4.5, '/image/compress');
  const panel = await contrast(page, '.controls-panel');
  expect(panel.bgLuminance, backgroundLabel('.controls-panel', panel, '/image/compress')).toBeLessThan(0.25);
  await expectMinContrast(page, '.select', 4.5, '/image/compress controls');

  const details = page.locator('.controls-panel .panel-details').first();
  await expect(details).toBeVisible();
  if (!(await details.evaluate((element) => (element as HTMLDetailsElement).open))) {
    await details.locator('summary').click();
  }
  await expect(page.locator('.controls-panel .note').first()).toBeVisible();
  await expectMinContrast(page, '.controls-panel .note', 4.5, '/image/compress');

  await expectMinContrast(page, '.btn-primary', 4.5, '/image/compress');
  const dropzone = await contrast(page, '.dropzone');
  expect(dropzone.bgLuminance, backgroundLabel('.dropzone', dropzone, '/image/compress')).toBeLessThan(0.25);
  await expectMinContrast(page, '.dropzone-hint', 4.5, '/image/compress');
  await expectMinContrast(page, '.dropzone-glyph', 3, '/image/compress icon');
});

test('dark theme: LaTeX editor source panel, paper and outline stay legible', async ({ page }) => {
  await seedStorage(page, { [THEME_KEY]: 'dark' });
  await page.goto('/latex/editor');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await waitForLatexEditor(page);

  const sourcePanel = await contrast(page, '.latex-source-panel');
  expect(
    sourcePanel.bgLuminance,
    backgroundLabel('.latex-source-panel', sourcePanel, '/latex/editor'),
  ).toBeLessThan(0.25);
  await expectMinContrast(page, '.latex-source', 4.5, '/latex/editor');
  await expectMinContrast(page, '.latex-snippet-btn', 4.5, '/latex/editor');
  await expectMinContrast(page, '.btn-secondary', 4.5, '/latex/editor');

  const paper = await contrast(page, '.latex-paper');
  expect(paper.bgLuminance, backgroundLabel('.latex-paper', paper, '/latex/editor')).toBeLessThan(0.25);
  await expectMinContrast(page, '.latex-paper .latex-title', 4.5, '/latex/editor');
  await expectMinContrast(page, '.latex-paper p', 4.5, '/latex/editor');

  await page.getByRole('button', { name: 'Outline', exact: true }).click();
  await expect(page.locator('.latex-outline-item').first()).toBeVisible();
  await expectMinContrast(page, '.latex-outline-item', 4.5, '/latex/editor outline');
});

test('dark theme: about prose and fact list stay legible', async ({ page }) => {
  await seedStorage(page, { [THEME_KEY]: 'dark' });
  await page.goto('/about/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await expectMinContrast(page, '.prose-page p', 4.5, '/about/');
  await expectMinContrast(page, '.fact-list li', 4.5, '/about/');
});

test('390px dark theme has no horizontal overflow and keeps the toggle and nav links in view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/tools/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  const toggle = page.locator('[data-theme-toggle]');
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(toggle).toBeVisible();

  const layout = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    layout.scrollWidth,
    `dark theme at 390px must not overflow horizontally (scrollWidth ${layout.scrollWidth} vs innerWidth ${layout.innerWidth})`,
  ).toBeLessThanOrEqual(layout.innerWidth + 1);

  const box = await toggle.boundingBox();
  expect(box, 'theme toggle should have a layout box at 390px').not.toBeNull();
  if (box) {
    expect(box.x, 'theme toggle left edge should be inside the 390px viewport').toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, 'theme toggle right edge should be inside the 390px viewport').toBeLessThanOrEqual(391);
    expect(box.y, 'theme toggle top edge should be inside the viewport').toBeGreaterThanOrEqual(0);
    expect(box.y + box.height, 'theme toggle bottom edge should be inside the viewport').toBeLessThanOrEqual(845);
  }

  await expect(page.locator('nav.nav-links a:visible'), 'all six main nav links should remain visible').toHaveCount(6);
  const nav = await page.locator('nav.nav-links').boundingBox();
  expect(nav, 'main nav should have a layout box at 390px').not.toBeNull();
  if (nav) {
    expect(nav.x, 'main nav left edge should be inside the 390px viewport').toBeGreaterThanOrEqual(0);
    expect(nav.x + nav.width, 'main nav right edge should be inside the 390px viewport').toBeLessThanOrEqual(391);
  }
});
