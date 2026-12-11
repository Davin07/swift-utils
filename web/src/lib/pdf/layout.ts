export type PageSizeName = 'a4' | 'letter' | 'fit';
export type Orientation = 'portrait' | 'landscape';

const SIZES = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612, height: 792 },
} as const;

export type ImagePlacement = {
  pageWidth: number;
  pageHeight: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

/**
 * Places one image on a page with a uniform margin. "Fit" keeps the image's
 * own size and adds the margin on every side.
 */
export function placeImage(
  imageWidth: number,
  imageHeight: number,
  pageSize: PageSizeName,
  orientation: Orientation,
  margin: number,
): ImagePlacement {
  if (imageWidth <= 0 || imageHeight <= 0) throw new Error('The image has no drawable pixels.');

  if (pageSize === 'fit') {
    return {
      pageWidth: imageWidth + margin * 2,
      pageHeight: imageHeight + margin * 2,
      x: margin,
      y: margin,
      width: imageWidth,
      height: imageHeight,
    };
  }

  const base = SIZES[pageSize];
  const pageWidth = orientation === 'landscape' ? base.height : base.width;
  const pageHeight = orientation === 'landscape' ? base.width : base.height;
  const availableWidth = Math.max(1, pageWidth - margin * 2);
  const availableHeight = Math.max(1, pageHeight - margin * 2);
  const scale = Math.min(availableWidth / imageWidth, availableHeight / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;

  return {
    pageWidth,
    pageHeight,
    x: (pageWidth - width) / 2,
    y: (pageHeight - height) / 2,
    width,
    height,
  };
}
