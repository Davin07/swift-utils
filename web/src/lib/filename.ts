const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
};

/** File name without its extension, reduced to characters safe on every OS. */
export function stemOf(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? name;
  const dot = base.lastIndexOf('.');
  const raw = dot > 0 ? base.slice(0, dot) : base;
  const stem = raw
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '-')
    .replace(/[-_.]{2,}/g, '-')
    .replace(/^[-_.]+|[-_.]+$/g, '');
  return stem.length > 0 ? stem.slice(0, 80) : 'image';
}

const EXTENSION_BY_FORMAT = {
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp',
  avif: 'avif',
} as const;

export type NamedFormat = keyof typeof EXTENSION_BY_FORMAT;

export function extensionFor(format: NamedFormat): string {
  return EXTENSION_BY_FORMAT[format];
}

export function extensionForMime(mime: string): string {
  return EXTENSION_BY_MIME[mime.toLowerCase()] ?? 'png';
}

export function deriveFilename(
  originalName: string,
  options: { suffix?: string; extension: string },
): string {
  const stem = stemOf(originalName);
  const suffix = options.suffix ? `-${options.suffix.replace(/[^\w-]+/g, '-')}` : '';
  const extension = options.extension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
  return `${stem}${suffix}.${extension}`;
}

/** Keeps ZIP entries unique without changing the first occurrence. */
export function uniqueName(name: string, taken: Set<string>): string {
  if (!taken.has(name)) {
    taken.add(name);
    return name;
  }

  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';

  let counter = 2;
  let candidate = `${stem}-${counter}${extension}`;
  while (taken.has(candidate)) {
    counter += 1;
    candidate = `${stem}-${counter}${extension}`;
  }
  taken.add(candidate);
  return candidate;
}
