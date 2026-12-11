export type OutputFormat = 'jpeg' | 'png' | 'webp' | 'avif';

export const MIME_BY_FORMAT: Record<OutputFormat, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
};

export const FORMAT_LABEL: Record<OutputFormat, string> = {
  jpeg: 'JPEG',
  png: 'PNG',
  webp: 'WebP',
  avif: 'AVIF',
};

export function isOutputFormat(value: string): value is OutputFormat {
  return value === 'jpeg' || value === 'png' || value === 'webp' || value === 'avif';
}

export const FORMAT_TRANSPARENCY: Record<OutputFormat, string> = {
  jpeg: 'JPEG has no alpha channel, so transparent areas are filled white.',
  png: 'PNG keeps transparency and is lossless.',
  webp: 'WebP keeps transparency. Quality controls the lossy encode.',
  avif: 'AVIF keeps transparency. Quality controls the lossy encode.',
};

export type CropRect = { x: number; y: number; width: number; height: number };

export type EncodeOptions = {
  format: OutputFormat;
  quality?: number;
  width?: number;
  height?: number;
  crop?: CropRect;
  background?: string;
};

export type EncodedImage = {
  blob: Blob;
  width: number;
  height: number;
};

function contextFor(canvas: HTMLCanvasElement, alpha: boolean): CanvasRenderingContext2D {
  const context = canvas.getContext('2d', { alpha });
  if (!context) throw new Error('This browser cannot create a canvas context.');
  return context;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality: number | undefined,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`The browser could not encode ${mime}.`));
      },
      mime,
      quality,
    );
  });
}

const supportCache = new Map<OutputFormat, boolean>();

export async function supportsFormat(format: OutputFormat): Promise<boolean> {
  const cached = supportCache.get(format);
  if (cached !== undefined) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 2;
  try {
    const blob = await canvasToBlob(canvas, MIME_BY_FORMAT[format], format === 'png' ? undefined : 0.9);
    const supported = blob.type === MIME_BY_FORMAT[format];
    supportCache.set(format, supported);
    return supported;
  } catch {
    supportCache.set(format, false);
    return false;
  }
}

export function clampQuality(quality: number): number {
  if (!Number.isFinite(quality)) return 0.8;
  return Math.min(1, Math.max(0.05, quality));
}

/** Paints a bitmap into a fresh canvas at the requested size, optionally cropped. */
export function renderBitmap(
  bitmap: ImageBitmap,
  options: Pick<EncodeOptions, 'width' | 'height' | 'crop' | 'background' | 'format'>,
): HTMLCanvasElement {
  const width = Math.max(1, Math.round(options.width ?? options.crop?.width ?? bitmap.width));
  const height = Math.max(1, Math.round(options.height ?? options.crop?.height ?? bitmap.height));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const context = contextFor(canvas, options.format !== 'jpeg');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';

  if (options.format === 'jpeg') {
    context.fillStyle = options.background ?? '#ffffff';
    context.fillRect(0, 0, width, height);
  }

  const crop = options.crop;
  if (crop) {
    context.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
  } else {
    context.drawImage(bitmap, 0, 0, width, height);
  }

  return canvas;
}

export async function encodeCanvas(
  canvas: HTMLCanvasElement,
  format: OutputFormat,
  quality?: number,
): Promise<Blob> {
  const mime = MIME_BY_FORMAT[format];
  const blob = await canvasToBlob(
    canvas,
    mime,
    format === 'png' ? undefined : clampQuality(quality ?? 0.85),
  );

  if (blob.type !== mime) {
    throw new Error(`This browser cannot encode ${FORMAT_LABEL[format]}. Try another format.`);
  }
  return blob;
}

export async function encodeBitmap(
  bitmap: ImageBitmap,
  options: EncodeOptions,
): Promise<EncodedImage> {
  const canvas = renderBitmap(bitmap, options);
  const blob = await encodeCanvas(canvas, options.format, options.quality);
  return { blob, width: canvas.width, height: canvas.height };
}
