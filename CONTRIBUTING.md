# Contributing

## Setup

```sh
cd web
npm install
npm run dev
```

Node 20 or newer. The app is static; there is no backend to configure and no environment variables are required for development.

## Before opening a pull request

Run the same checks CI would:

```sh
cd web
npm run check      # astro check: types, diagnostics, 0 warnings expected
npm run build      # must produce 28 pages
npm test           # Vitest
npm run test:e2e   # Playwright
```

If you changed files under `src/`, `public/` or `e2e/`, say what you verified in the PR description. Screenshots for visual changes help.

## Conventions

- Processing stays in the browser. A change that sends file bytes to a server will be declined.
- Keep the tool registry (`src/data/tools.ts`) as the single source for names, categories and accepted formats.
- Interactive tools render through `Workbench`, which owns the layout, the idle state and the control rail. New tools should use it rather than a bespoke shell.
- The compare component (`src/components/tools/ComparePreview.tsx`) draws both halves from one normalised source rectangle. Do not introduce per-bitmap pixel offsets; they misregister the crops when the encoded result is capped to a different max edge.
- If you change cached assets, bump `VERSION` in `public/sw.js`. Assets are cache-first, so an unchanged version keeps old images in returning browsers.
- Tests that upload files must wait for hydration first (`astro-island` losing its `ssr` attribute); otherwise `setInputFiles` lands before React has attached handlers.

## Reporting bugs

Include the tool, the browser, the file type and size, and what you expected. If a download is wrong, describe the receipt numbers shown on screen. Do not attach private documents; a synthetic sample is enough.
