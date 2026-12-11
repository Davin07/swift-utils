export type ToolCategory = 'image' | 'pdf' | 'word';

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
];

export const IMAGE_TOOLS = TOOLS.filter((tool) => tool.category === 'image');

export function toolsFor(category: ToolCategory): ToolEntry[] {
  return TOOLS.filter((tool) => tool.category === category);
}

export function findTool(id: string): ToolEntry | undefined {
  return TOOLS.find((tool) => tool.id === id);
}
