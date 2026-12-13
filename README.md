# SwiftUtils

[![CI](https://github.com/Davin07/swift-utils/actions/workflows/ci.yml/badge.svg)](https://github.com/Davin07/swift-utils/actions/workflows/ci.yml)

File tools that run in your browser tab. Compress an image, merge a PDF, convert a Word document. Nothing is uploaded, nothing needs an account, and after the first load it works offline.

Live: **https://swift-utils.pages.dev**

![SwiftUtils landing page](docs/landing.jpg)

## Why it exists

Most "free online converters" are upload forms with an ad wall: your file leaves your machine, waits in someone's queue, and comes back a different size. Every tool here does the work in the page instead. The browser already has an image encoder, a canvas, and enough JavaScript to run [pdf-lib](https://pdf-lib.js.org/) and [pdf.js](https://mozilla.github.io/pdf.js/). The network is only used to fetch the app itself, then the service worker takes over.

The UI takes the same position. Where a tool claims a saving, it shows the receipt: source size, result size, the change, and a 100% crop comparison taken from the same pixels on both sides.

## Tools

| Category | Tools |
| --- | --- |
| Image (8) | Compress, Convert, Resize, Crop, Rotate and flip, Inspect metadata, Strip metadata, Batch convert |
| PDF (9) | Merge, Split, Compress, Organise pages, Images to PDF, PDF to PNG or JPG, Watermark, Sign, Inspect or strip metadata |
| Word (4) | DOCX to HTML, DOCX to Markdown, DOCX to plain text, HTML or Markdown to DOCX |

All 21 run client-side. The home page demo is not a mock: the "compressed" image is a real quality-80 encode (319 kB from 385 kB), produced by the same browser encoder the compress tool uses.

## Stack

- [Astro 5](https://astro.build/) static output, [React 19](https://react.dev/) islands for the interactive tools
- [Tailwind 4](https://tailwindcss.com/) via `@tailwindcss/vite`
- TypeScript, Vitest for unit tests, Playwright for end-to-end
- `pdf-lib` and `pdfjs-dist` for PDF work, `fflate` for zip, `exifr` for EXIF
- IBM Plex Sans and Mono via Fontsource
- A small service worker caches the shell and visited pages; navigations stay network-first, assets are cache-first

## Repository layout

```
web/                 the application
  src/pages/         routes: landing, tools hub, per-tool pages
  src/components/    shared UI, Workbench shell, tool components
  src/lib/           encoders, PDF and DOCX plumbing, byte formatting
  src/data/tools.ts  the tool registry (name, category, accepted formats, route)
  public/            images, manifest, service worker
  e2e/               Playwright specs
README.md            this file
```

## Running it

Requires Node 20 or newer.

```sh
cd web
npm install
npm run dev        # http://localhost:4321
```

Other commands:

```sh
npm run build      # static build into web/dist
npm run preview    # serve the build on :4322
npm run check      # astro check (types and diagnostics)
npm test           # Vitest, 75 tests
npm run test:e2e   # Playwright, 28 tests across chromium
npm run shots      # regenerate screenshot fixtures
```

Playwright starts its own preview server. Specs that upload files wait for the island to hydrate before calling `setInputFiles`, because a server-rendered island has the DOM but no handlers yet.

## Deployment

The site is a static build, currently hosted on Cloudflare Pages as a direct upload project:

```sh
cd web
SITE_URL=https://your.domain npm run build
npx wrangler pages deploy dist --project-name swift-utils
```

`SITE_URL` sets the canonical origin used by the sitemap and metadata; it defaults to `https://swift-utils.pages.dev`. If you change the demo images or styles, bump `VERSION` in `public/sw.js` so returning visitors drop the old cache.

## Privacy model

- File bytes never leave the tab. No upload endpoint exists in this codebase.
- No accounts, no analytics, no third-party scripts.
- The service worker caches the app shell and visited pages so repeat visits work offline.
- Metadata tools read EXIF locally and the strip tool removes it before download.

## Credits

- Hero photograph: [Christopher Politano on Unsplash](https://unsplash.com/photos/blue-lake-reflecting-towering-green-mountains-and-clear-sky-KxoWWmNbjcg), used under the Unsplash License. The demo pair and the 100% crops are derived from that file: the original, and a quality-80 re-encode made in-browser.
- Document specimens are rendered from HTML for the worked examples.
- IBM Plex fonts are licensed under the SIL Open Font License.

## License

MIT. See [LICENSE](LICENSE).

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the checks that need to pass.
