export type ToolCategory = 'image' | 'pdf' | 'word' | 'latex';

export type ToolEntry = {
  id: string;
  name: string;
  href: string;
  blurb: string;
  category: ToolCategory;
  /** What the tool does to the file, shown on the tool page. */
  effect: string;
  accepted: string;
};

export const CATEGORY_LABEL: Record<ToolCategory, string> = {
  image: 'Image',
  pdf: 'PDF',
  word: 'Word',
  latex: 'LaTeX',
};

export const TOOLS: ToolEntry[] = [
  {
    id: 'compress',
    name: 'Compress',
    href: '/image/compress',
    blurb: 'Lower the byte count with a quality slider; the result is weighed beside the original.',
    category: 'image',
    effect: 'Re-encodes the pixels at the chosen quality. EXIF is not carried over.',
    accepted: 'JPEG, PNG, WebP, AVIF, GIF, BMP',
  },
  {
    id: 'convert',
    name: 'Convert',
    href: '/image/convert',
    blurb: 'PNG, JPEG, WebP or AVIF, with the transparency rule for each target stated up front.',
    category: 'image',
    effect: 'Re-encodes into the target format. Transparency is kept except for JPEG.',
    accepted: 'JPEG, PNG, WebP, AVIF, GIF, BMP',
  },
  {
    id: 'resize',
    name: 'Resize',
    href: '/image/resize',
    blurb: 'Set pixels or percent, lock the aspect ratio, keep the source format.',
    category: 'image',
    effect: 'Re-encodes at the new dimensions in the source format.',
    accepted: 'JPEG, PNG, WebP, AVIF, GIF, BMP',
  },
  {
    id: 'crop',
    name: 'Crop',
    href: '/image/crop',
    blurb: 'Drag a free box or pick 1:1, 4:5, 16:9 or 9:16, with arrow-key nudging.',
    category: 'image',
    effect: 'Re-encodes the selected rectangle; the rest of the image is dropped.',
    accepted: 'JPEG, PNG, WebP, AVIF, GIF, BMP',
  },
  {
    id: 'rotate',
    name: 'Rotate and flip',
    href: '/image/rotate',
    blurb: 'Quarter turns, horizontal or vertical flip, and a ±15° straighten in one pass.',
    category: 'image',
    effect: 'Re-encodes once with every transform applied.',
    accepted: 'JPEG, PNG, WebP, AVIF, GIF, BMP',
  },
  {
    id: 'metadata',
    name: 'Inspect metadata',
    href: '/image/metadata',
    blurb: 'EXIF, camera, dimensions and colour profile, with GPS called out as a warning.',
    category: 'image',
    effect: 'Reads only. Nothing is written and nothing is uploaded.',
    accepted: 'JPEG, PNG, WebP, AVIF, GIF, BMP',
  },
  {
    id: 'strip-metadata',
    name: 'Strip metadata',
    href: '/image/strip-metadata',
    blurb: 'Remove EXIF, GPS and camera fields; JPEG stays lossless when the library allows.',
    category: 'image',
    effect: 'JPEG is stripped byte for byte with no re-encode; other formats are re-encoded.',
    accepted: 'JPEG, PNG, WebP, AVIF',
  },
  {
    id: 'batch',
    name: 'Batch convert',
    href: '/images/batch',
    blurb: 'Many images in, one ZIP out, with the total before and after shown.',
    category: 'image',
    effect: 'Re-encodes each file at the chosen format and quality, then zips the results.',
    accepted: 'JPEG, PNG, WebP, AVIF, GIF, BMP',
  },
  {
    id: 'pdf-merge',
    name: 'Merge PDFs',
    href: '/pdf/merge',
    blurb: 'Several PDFs in, one document out, with the running page count before you merge.',
    category: 'pdf',
    effect: 'Copies every page, in the order you set, into one new PDF. Source bookmarks and form fields are not carried over.',
    accepted: 'PDF',
  },
  {
    id: 'pdf-split',
    name: 'Split PDF',
    href: '/pdf/split',
    blurb: 'Page ranges, every N pages, or a hand-picked set, with a ZIP when more than one PDF comes out.',
    category: 'pdf',
    effect: 'Copies the pages you pick into new PDFs. The source is never modified.',
    accepted: 'PDF',
  },
  {
    id: 'pdf-compress',
    name: 'Compress PDF',
    href: '/pdf/compress',
    blurb: 'Re-serialise with object streams and drop unused objects, with the real limit stated up front.',
    category: 'pdf',
    effect: 'Re-serialises the document with object streams and drops pages and objects that nothing references.',
    accepted: 'PDF',
  },
  {
    id: 'pdf-organise',
    name: 'Organise pages',
    href: '/pdf/organise',
    blurb: 'Visual page thumbnails: rotate, delete and reorder, then build a fresh PDF.',
    category: 'pdf',
    effect: 'Copies every page into a new PDF in the order you set, with your rotations applied.',
    accepted: 'PDF',
  },
  {
    id: 'pdf-images',
    name: 'Images to PDF',
    href: '/pdf/images-to-pdf',
    blurb: 'One JPEG, PNG or WebP per page, on A4, Letter or the image’s own size.',
    category: 'pdf',
    effect: 'Draws each image on its own page in a new PDF. Images are re-encoded through the canvas first.',
    accepted: 'JPEG, PNG, WebP',
  },
  {
    id: 'pdf-to-image',
    name: 'PDF to PNG or JPG',
    href: '/pdf/to-image',
    blurb: 'Render a page range at 72 to 300 DPI, with one image per page or a ZIP for the set.',
    category: 'pdf',
    effect: 'Renders each page with pdf.js at the DPI you choose. The PDF is not modified.',
    accepted: 'PDF',
  },
  {
    id: 'pdf-watermark',
    name: 'Watermark PDF',
    href: '/pdf/watermark',
    blurb: 'Text, opacity, rotation, position and a page range, drawn into a new copy.',
    category: 'pdf',
    effect: 'Draws the text on the chosen pages of a new copy. The watermark becomes page content.',
    accepted: 'PDF',
  },
  {
    id: 'pdf-sign',
    name: 'Sign PDF',
    href: '/pdf/sign',
    blurb: 'Draw or type a signature, place it on a page, and flatten it into a new PDF.',
    category: 'pdf',
    effect: 'Draws your signature on one page of a new copy and flattens it. It is not a cryptographic signature.',
    accepted: 'PDF',
  },
  {
    id: 'pdf-inspect',
    name: 'Inspect or strip PDF metadata',
    href: '/pdf/inspect',
    blurb: 'Title, author, producer and dates, then a clean copy without the original fields.',
    category: 'pdf',
    effect: 'Reads the document information dictionary. The clean copy carries none of the original metadata fields.',
    accepted: 'PDF',
  },
  {
    id: 'docx-to-html',
    name: 'DOCX to HTML',
    href: '/word/docx-to-html',
    blurb: 'Headings, paragraphs, lists, links and tables as semantic HTML, ready to paste.',
    category: 'word',
    effect: 'Reads word/document.xml and writes semantic HTML. Layout, images and tracked changes are not reproduced.',
    accepted: 'DOCX',
  },
  {
    id: 'docx-to-markdown',
    name: 'DOCX to Markdown',
    href: '/word/docx-to-markdown',
    blurb: 'A predictable Markdown file from a Word document, with the mapping stated before you convert.',
    category: 'word',
    effect: 'Reads word/document.xml and writes Markdown. Images, columns and tracked changes are dropped.',
    accepted: 'DOCX',
  },
  {
    id: 'docx-to-text',
    name: 'DOCX to plain text',
    href: '/word/docx-to-text',
    blurb: 'Reading order without markup; tables keep their cells on one tab-separated line.',
    category: 'word',
    effect: 'Reads word/document.xml and writes plain text. Every visual style is dropped.',
    accepted: 'DOCX',
  },
  {
    id: 'to-docx',
    name: 'HTML or Markdown to DOCX',
    href: '/word/to-docx',
    blurb: 'Paste HTML or Markdown and take a real .docx with headings, lists, links and tables.',
    category: 'word',
    effect: 'Builds a .docx package from headings, paragraphs, lists, links and tables. CSS and images are dropped.',
    accepted: 'HTML, Markdown',
  },
  {
    id: 'latex-editor',
    name: 'LaTeX editor',
    href: '/latex/editor',
    blurb: 'Write LaTeX with a live typeset preview, math, templates, diagnostics and local autosave.',
    category: 'latex',
    effect: 'Renders a practical LaTeX subset in this tab with KaTeX: sections, lists, tables, links, verbatim and math. It is not a full TeX distribution, custom packages are ignored, and PDF export uses the browser print dialog.',
    accepted: 'LaTeX (.tex)',
  },
];

export const IMAGE_TOOLS = TOOLS.filter((tool) => tool.category === 'image');

export const PDF_TOOLS = TOOLS.filter((tool) => tool.category === 'pdf');

export const WORD_TOOLS = TOOLS.filter((tool) => tool.category === 'word');

export const LATEX_TOOLS = TOOLS.filter((tool) => tool.category === 'latex');

export function toolsFor(category: ToolCategory): ToolEntry[] {
  return TOOLS.filter((tool) => tool.category === category);
}

export function findTool(id: string): ToolEntry | undefined {
  return TOOLS.find((tool) => tool.id === id);
}
