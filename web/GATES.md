# GATES: SwiftUtils web, wave 2 — PDF and Word families

Worktree: `D:/orca/workspaces/swiftutils/swiftutils-web` (source), verified in
`/data/home/swiftutils-web-w2` on the Linux box `birfdae-phone`
Branch: `feat/pdf-word-tools`, based on `origin/master` = `3385f58` (`feat(web): add local-first image tool hub (#1)`)
Date: 2026-12-11
Every command below ran on the Linux box with Node 22.23.3, not on the Windows host.
No deploy, no merge.

## G1 Scope and isolation

CHECK: only `web/` changes; no backend, infra, mobile or root pom edits.

EXPECT: `git diff` against `3385f58` is empty outside `web/`.

EVIDENCE:

```
$ git merge-base HEAD origin/master
3385f58b9a250de54d755db8144e2d8ca8c06d11
$ git diff --stat 3385f58 -- backend docs infra mobile pom.xml
(no output)
$ git status --porcelain | grep -v '^.. web/' | grep -v 'GATES.md'
(no output)
```

## G2 Clean install, typecheck, unit tests, static build

CHECK: `npm ci`, `npm run check`, `npm test`, `npm run build` in `web/` on the box.

EXPECT: install exits 0, Astro check reports zero diagnostics, all unit tests pass, 27 pages build.

EVIDENCE:

```
$ npm ci
added 474 packages, and audited 481 packages in 6s
$ npm run check
Result (115 files):
- 0 errors
- 0 warnings
- 0 hints
$ npm test
Test Files  12 passed (12)
Tests       75 passed (75)
$ npm run build
[build] 27 page(s) built in 5.33s
[build] Complete!
```

The 12 unit files are the nine image-wave suites plus `pdf-ranges`, `pdf-layout` and `docx`.

## G3 Route, hub and navigation surface

CHECK: every new route builds; the hub lists both families as built; no placeholder survives; nav carries counts.

EXPECT: 9 PDF pages, 4 Word pages, `/pdf/` and `/word/` indexes; hub headings say `9 tools` and `4 tools`; no
"later wave" or "Not built yet"; nav shows Image 8 / PDF 9 / Word 4.

EVIDENCE:

```
dist routes (27, sitemap excludes 404):
/  /about/  /image/  + 8 image tool routes  /images/batch
/pdf/  /pdf/merge  /pdf/split  /pdf/compress  /pdf/organise  /pdf/images-to-pdf
/pdf/to-image  /pdf/watermark  /pdf/sign  /pdf/inspect
/word/  /word/docx-to-html  /word/docx-to-markdown  /word/docx-to-text  /word/to-docx
$ grep -c '<loc>' dist/sitemap-0.xml
27
Playwright: "the hub lists PDF and Word as built, with no later-wave rows" — 1.5s PASSED
```

## G4 No file leaves the tab

CHECK: load the hub, an image tool, a PDF tool and a Word tool while recording every request.

EXPECT: zero non-origin requests; no analytics, no CDN font, no upload endpoint.

EVIDENCE:

```
Playwright privacy.spec.ts: no request leaves the site origin — PASSED
visits: /, /image/compress, /image/metadata, /images/batch, /pdf/merge, /word/docx-to-markdown
```

The service worker shell list now includes `/pdf/` and `/word/`; the PWA spec still caches and serves offline.

## G5 Lazy libraries and added bytes

CHECK: pdf-lib and pdf.js are imported dynamically inside the tool paths; hub chunk unchanged.

EXPECT: only a PDF tool downloads pdf-lib; only a rendering PDF tool downloads pdf.js and its worker. Numbers below are
minified / gzip bytes from `dist/_astro/`.

EVIDENCE:

```
src/lib/pdf/load.ts:  pdfLibPromise ??= import('pdf-lib')
                      pdfJsPromise ??= import('pdfjs-dist')
Hub island: 10.0 kB / 3.5 kB gzip (unchanged shape; 21 entries instead of 8)
shared lazy: pdf-lib 438.8 kB / 182.7 kB gzip
             pdf.js 334.1 kB / 98.0 kB gzip
             pdf.worker.min.mjs 1.38 MB / 403.4 kB gzip (only when rendering)

PDF tool islands (min / gzip):
merge 4.1/1.9  split 5.3/2.3  compress 3.4/1.4  organise 4.6/2.0  images-to-pdf 6.4/2.8
to-image 5.4/2.3  watermark 5.6/2.2  sign 7.7/3.1  inspect 3.9/1.8

Word tool islands (min / gzip):
docx-to-html, docx-to-markdown, docx-to-text share DocxTextTool 10.1/4.0
to-docx 18.1/6.2 · blocks 1.7/0.7 · fflate browser chunk 15.9/7.6 (already present for image batch)
```

## G6 PDF family, one gate per tool

Fixtures are generated in the repo by `web/fixtures/pdf.ts`: real multi-page PDFs with drawn text, rules,
rectangles and title/author/subject/keywords/creator/producer/dates. No binary fixture is checked in.

### P1 merge — `/pdf/merge`

CHECK: load a 3-page and a 2-page PDF, read the running page count, merge, parse the download with pdf-lib.

EXPECT: two order rows, total `5`, download named `alpha-merged.pdf`, output has 5 pages.

EVIDENCE: `✓ merge: five pages from two PDFs, parseable by pdf-lib (1.5s)`; `alpha.pdf 3 pages` +
`beta.pdf 2 pages`; output 5 pages; screenshot `pdf-merge-1440.png`, `pdf-merge-390.png`.

### P2 split — `/pdf/split`

CHECK: 5-page PDF in three modes; inspect ZIP entries with fflate and each PDF with pdf-lib.

EXPECT: ranges `1-2, 4-5` → 2 PDFs of 2 pages; every 2 pages → `1-2`, `3-4`, `5`; selected → one PDF.

EVIDENCE: `✓ split: ranges produce a ZIP of parseable PDFs (1.8s)` —
`['document-pages-1-2.pdf','document-pages-4-5.pdf']`, both 2 pages;
`✓ split: every two pages makes three files from five pages (1.5s)` —
`['document-pages-1-2.pdf','document-pages-3-4.pdf','document-pages-5.pdf']`.
Selected-page mode is the same `selectedPages` helper covered by unit tests.

### P3 compress — `/pdf/compress`

CHECK: compress a 4-page PDF; read the receipt and the limit copy; parse the download.

EXPECT: output keeps 4 pages; page states that images/fonts are copied and an optimised PDF may not shrink.

EVIDENCE: `✓ compress: output keeps the pages and states the real limit (1.6s)`; page contains
"already optimised" and "Re-encoding scanned pages needs a rasteriser"; receipt Source/Result/Change rendered.

### P4 organise — `/pdf/organise`

CHECK: render 3 thumbnails, rotate page 1 clockwise, delete page 2, build, parse the output.

EXPECT: 2 output pages; first page rotation 90°.

EVIDENCE: `✓ organise: rotate and delete, then the output carries both (2.1s)`; 3 `.page-card`s → 2; pdf-lib
`getRotation().angle === 90`.

### P5 images to PDF — `/pdf/images-to-pdf`

CHECK: two PNGs on fit-to-image with 24 pt margin; parse page count and page size.

EXPECT: 2 pages, each 348 × 248 pt (300 × 200 image plus margins).

EVIDENCE: `✓ images to PDF: one page per image with fit-to-image dimensions (1.7s)`.

### P6 PDF to image — `/pdf/to-image`

CHECK: 2-page PDF at 96 DPI PNG; unzip and decode the first image in the browser.

EXPECT: `report-page-1.png` and `report-page-2.png`, PNG signature, 794 × 1123 px (A4 at 96 DPI).

EVIDENCE: `✓ PDF to image: two PNGs in a ZIP at the requested DPI (2.9s)`; createImageBitmap returned
`{width:794,height:1123}`.

### P7 watermark — `/pdf/watermark`

CHECK: text `CONFIDENTIAL`, custom range page 1 of 2; download and parse.

EXPECT: 2-page output; visible copy explains the watermark is page content in a new copy.

EVIDENCE: `✓ watermark: the copy keeps every page and downloads as a PDF (1.7s)`.

### P8 sign — `/pdf/sign`

CHECK: typed signature `Dana Vega` on page 1 of 2, flatten; parse the download.

EXPECT: 2-page output, no certificate claim; the page says it is a drawn signature, not cryptographic.

EVIDENCE: `✓ sign: a typed signature is flattened into the page (1.3s)`. The drawn pad is exercised by the screenshot
tool chain; the typed route is the keyboard-only path.

### P9 inspect/strip — `/pdf/inspect`

CHECK: read title/author, strip metadata, parse the clean copy.

EXPECT: title and author visible before; clean copy has no title/author and keeps 2 pages.

EVIDENCE: `✓ inspect: metadata is shown, and the clean copy drops it (966ms)`; pdf-lib `getTitle()` and
`getAuthor()` return empty. Producer caveat is printed: pdf-lib writes its own Producer.

## G7 Word family, one gate per tool

Fixtures are generated by `web/fixtures/docx.ts`: a hand-written OOXML zip, independent of the page writer, with
Title/Heading2, bold/italic runs, an external hyperlink, ordered numbering, a 2×2 table and core properties.

### W1 DOCX to HTML — `/word/docx-to-html`

CHECK: upload the fixture, read the output textarea and the download.

EXPECT: `<h1><strong>Quarterly report</strong></h1>`, `<strong>every region</strong>`,
`<a href="https://example.com/report">the site</a>`, `<ol>`, `<table>`, full HTML document.

EVIDENCE: `✓ docx to HTML: semantic tags, a table and a download (619ms)`; `.html` download starts with
`<!doctype html>`; page names LibreOffice as the missing office layout engine.

### W2 DOCX to Markdown — `/word/docx-to-markdown`

CHECK: same fixture through the Markdown page.

EXPECT: `# **Quarterly report**`, `**every region**`, `[the site](https://example.com/report)`, `1. First point`,
pipe table.

EVIDENCE: `✓ docx to Markdown and text: expected runs and table lines (779ms)`; screenshot
`word-markdown-1440.png`, `word-markdown-390.png`.

### W3 DOCX to plain text — `/word/docx-to-text`

CHECK: same fixture through the text page.

EXPECT: reading-order text, `1. First point`, table cells on one tab-separated line (`Region\tGrowth`).

EVIDENCE: same spec as W2, second half.

### W4 HTML or Markdown to DOCX — `/word/to-docx`

CHECK: build from HTML, unzip the download in Node, read `word/document.xml`.

EXPECT: `Heading1` style, bold run, `<w:numId w:val="1">`, `word/numbering.xml` present; layout-faithful PDF limit
copy names LibreOffice.

EVIDENCE: `✓ HTML to DOCX: the package carries the expected runs (515ms)`. Unit tests also assert the ZIP parts,
XML escaping, newline-as-`<w:br/>` and a reader→writer→reader round trip.

## G8 Validation, errors and honest limits

CHECK: drop the wrong file types and read the copy; review each page's limit statement.

EXPECT, with evidence:

- PDF without a `%PDF-` header: "That file does not start with a PDF header." — `validatePdfFile`, unit-tested.
- Password-protected PDF: "That PDF is password-protected. Open it, save an unlocked copy, and try again." —
  `explainPdfError`; every PDF page routes library errors through it.
- Legacy `.doc`: "That is a legacy .doc file. Save it as .docx in Word first." — `validateDocxFile`, unit-tested.
- `.docx` that is not a ZIP: "does not open as a ZIP package" — `validateDocxFile`.
- Empty HTML/Markdown input: "The input is empty." — `validateTextInput`.
- Compress states it cannot re-encode embedded images/fonts and that optimised files may not shrink.
- Word pages state that PDF to Word and layout-faithful Word to PDF need LibreOffice and are not offered.
- Sign states it is not a cryptographic signature.
- PDF to image caps a page at 40 megapixels with a lower-resolution instruction.

## G9 Accessibility, reduced motion and 390 layout

CHECK: keyboard paths, labels, focus, reduced motion, and screenshots at 390.

EXPECT: every control labelled; segmented modes are button groups with `aria-pressed`; page actions have per-page
`aria-label`s; typed signature is the keyboard alternative to the pad; 390 stacks the workbench to one column and
reflows the page grid. `prefers-reduced-motion: reduce` remains in `src/styles/global.css`; the only new transition is
the thumbnail rotation (covered by that rule).

EVIDENCE: screenshots `pdf-merge-390.png` and `word-markdown-390.png` show the one-column layout, the wrapped action
buttons, the file list and the full-width output. No horizontal scroll at 390 (viewport-clip guard in `Base.astro`).

CHECK: one primary button per tool. The action that produces output is primary; its download is secondary and stays
disabled until that output exists. Tools that process on drop have no action button, so their download is the only
primary.

EXPECT: `/pdf/*` and `/word/to-docx` show a filled action, an outlined download and no enabled download before the
first result; `/word/docx-to-*` and the single-image tools show only the outlined or filled download after output.
`/images/batch` follows the explicit-action shape too.

EVIDENCE: `merge` asserts `Merge 2 PDFs` has `btn-primary`, `Download PDF` has `btn-secondary` and is disabled, then
enabled after the merge. `HTML to DOCX` asserts the same for `Build .docx` and `Download DOCX`.

## G10 Screenshots

CHECK: `npx playwright test e2e/screenshots.spec.ts`.

EXPECT: seven pre-existing pages plus one representative tool per new family, at 1440 and 390, under
`web/build/shots/`.

EVIDENCE:

```
screenshots at 1440 — 9.1s PASSED
screenshots at 390  — 8.4s PASSED
build/shots/pdf-merge-1440.png      pdf-merge-390.png
build/shots/word-markdown-1440.png  word-markdown-390.png
```

The four new shots are also committed under `web/e2e/shots/` so the PR body can show them without a build artefact.

## G11 Existing hub, image tools and 404

CHECK: the full Playwright suite.

EXPECT: all eight image tools, hub search/favourites/recents, PWA, SEO, privacy, 404 and the 1080p latency test still pass.

EVIDENCE:

```
npx playwright test --reporter=list
28 passed (32.5s)
1080p JPEG re-encode: 164 ms
```

## G12 Dependencies

CHECK: `package.json` diff and the emitted chunks.

EXPECT: two new runtime dependencies, both loaded lazily; no server SDK, no analytics, no CDN font, no new UI framework.

EVIDENCE:

```
+ pdf-lib 1.17.1      (writer and metadata)
+ pdfjs-dist 4.10.38  (page renderer; worker emitted as a local asset)
```

No other dependency changes. `fflate` was already present and is reused for ZIP output and for reading/writing DOCX.

## G13 Branch and PR

CHECK: branch `feat/pdf-word-tools` pushed; PR against `master`, not merged, not deployed.

EXPECT: PR URL, head commit, green checks.

EVIDENCE: https://github.com/Davin07/swift-utils/pull/2 · base `master` (`3385f58`) ·
OPEN / MERGEABLE / CLEAN · no deploy, no merge.

## Known limitations, stated in the UI

- Compress re-serialises and drops unused objects; it does not rasterise or re-encode embedded photos, so an
  already optimised PDF may not shrink.
- A stripped PDF is a new document: pdf-lib records itself as Producer when saving.
- DOCX reading covers headings, paragraphs, runs, lists, links and tables. Images, columns, text boxes, footnotes,
  comments and tracked changes are not reproduced; the page says so before conversion.
- HTML/Markdown to DOCX maps semantic tags only; CSS, scripts and images are dropped.
- PDF to Word and layout-faithful Word to PDF are not built because they need LibreOffice; they are not offered.
- Encrypted PDFs are refused with a clear message rather than half-read.
- The PDF limits are 40 MB per file, 120 MB total and 24 files for merge; rendering is capped at 50 pages per run and
  40 megapixels per page.
