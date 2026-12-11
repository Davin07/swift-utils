import { formatBytes } from './bytes';

export const MAX_FILE_BYTES = 40 * 1024 * 1024;

export type FileFamily =
  | 'jpeg'
  | 'png'
  | 'webp'
  | 'avif'
  | 'gif'
  | 'bmp'
  | 'svg'
  | 'other-image'
  | 'heic'
  | 'raw'
  | 'unknown';

export type RejectionReason = 'heic' | 'raw' | 'vector' | 'not-image' | 'too-large';

export type FileVerdict =
  | { ok: true; family: FileFamily }
  | { ok: false; reason: RejectionReason; message: string };

const MIME_FAMILY: Record<string, FileFamily> = {
  'image/jpeg': 'jpeg',
  'image/jpg': 'jpeg',
  'image/pjpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
  'image/x-ms-bmp': 'bmp',
  'image/svg+xml': 'svg',
  'image/heic': 'heic',
  'image/heif': 'heic',
};

const EXTENSION_FAMILY: Record<string, FileFamily> = {
  jpg: 'jpeg',
  jpeg: 'jpeg',
  jpe: 'jpeg',
  png: 'png',
  webp: 'webp',
  avif: 'avif',
  gif: 'gif',
  bmp: 'bmp',
  svg: 'svg',
  heic: 'heic',
  heif: 'heic',
  dng: 'raw',
  cr2: 'raw',
  cr3: 'raw',
  nef: 'raw',
  nrw: 'raw',
  arw: 'raw',
  srf: 'raw',
  orf: 'raw',
  raf: 'raw',
  rw2: 'raw',
  pef: 'raw',
  srw: 'raw',
};

export type FileMeta = { name: string; type: string; size: number };

function extensionOf(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? name;
  const dot = base.lastIndexOf('.');
  return dot >= 0 ? base.slice(dot + 1).toLowerCase() : '';
}

export function fileFamily(file: FileMeta): FileFamily {
  const byMime = MIME_FAMILY[file.type.toLowerCase()];
  if (byMime) return byMime;

  const byExtension = EXTENSION_FAMILY[extensionOf(file.name)];
  if (byExtension) return byExtension;

  if (file.type.startsWith('image/')) return 'other-image';
  return 'unknown';
}

const MESSAGES: Record<RejectionReason, string> = {
  heic: 'HEIC and HEIF photos are not supported. Export the photo as JPEG or PNG first.',
  raw: 'RAW camera files are not supported. Export the photo as JPEG or PNG first.',
  vector: 'SVG is a vector format and is not handled here. Use a PNG or JPEG.',
  'not-image': 'That file is not an image this tool can read.',
  'too-large': '',
};

export function validateFile(file: FileMeta, options: { maxBytes?: number } = {}): FileVerdict {
  const maxBytes = options.maxBytes ?? MAX_FILE_BYTES;
  const family = fileFamily(file);

  if (family === 'heic') return { ok: false, reason: 'heic', message: MESSAGES.heic };
  if (family === 'raw') return { ok: false, reason: 'raw', message: MESSAGES.raw };
  if (family === 'svg') return { ok: false, reason: 'vector', message: MESSAGES.vector };
  if (family === 'unknown' || family === 'other-image') {
    const known = family === 'other-image';
    if (!known) return { ok: false, reason: 'not-image', message: MESSAGES['not-image'] };
  }
  if (file.size > maxBytes) {
    return {
      ok: false,
      reason: 'too-large',
      message: `That file is ${formatBytes(file.size)}. The limit is ${formatBytes(maxBytes)}.`,
    };
  }

  return { ok: true, family };
}

/** The format a source keeps when a tool does not change it. */
export function sourceFormat(family: FileFamily): 'jpeg' | 'png' | 'webp' | 'avif' {
  if (family === 'jpeg') return 'jpeg';
  if (family === 'webp') return 'webp';
  if (family === 'avif') return 'avif';
  return 'png';
}
