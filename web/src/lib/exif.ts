import exifr from 'exifr';

export type MetaRow = { label: string; value: string; mono?: boolean };
export type MetaGroup = { title: string; rows: MetaRow[] };

export type GpsPosition = { latitude: number; longitude: number };

export type ImageMetadata = {
  groups: MetaGroup[];
  gps: GpsPosition | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function stringValue(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

function numberValue(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function first(record: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && value !== null) return value;
  }
  return undefined;
}

const ORIENTATION: Record<number, string> = {
  1: 'Normal',
  2: 'Mirrored horizontally',
  3: 'Rotated 180°',
  4: 'Mirrored vertically',
  5: 'Mirrored and rotated 90°',
  6: 'Rotated 90° clockwise',
  7: 'Mirrored and rotated 270°',
  8: 'Rotated 270° clockwise',
};

function formatDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().replace('T', ' ').slice(0, 19);
  }
  const text = stringValue(value);
  return text;
}

function formatExposure(value: unknown): string | null {
  const seconds = numberValue(value);
  if (seconds === null || seconds <= 0) return null;
  if (seconds >= 1) return `${Number(seconds.toFixed(2))} s`;
  return `1/${Math.round(1 / seconds)} s`;
}

function formatAperture(value: unknown): string | null {
  const fNumber = numberValue(value);
  if (fNumber === null) return null;
  return `f/${Number(fNumber.toFixed(1))}`;
}

function formatFocalLength(value: unknown): string | null {
  const focal = numberValue(value);
  if (focal === null) return null;
  return `${Number(focal.toFixed(1))} mm`;
}

function row(label: string, value: string | null, mono = false): MetaRow | null {
  return value ? { label, value, mono } : null;
}

function compact(rows: Array<MetaRow | null>): MetaRow[] {
  return rows.filter((entry): entry is MetaRow => entry !== null);
}

export async function readImageMetadata(file: File): Promise<ImageMetadata> {
  let parsed: unknown;
  try {
    parsed = await exifr.parse(file, {
      tiff: true,
      exif: true,
      gps: true,
      interop: false,
      translateValues: true,
      reviveValues: true,
      mergeOutput: true,
      sanitize: false,
    });
  } catch {
    parsed = null;
  }

  const record = isRecord(parsed) ? parsed : {};

  const make = stringValue(first(record, ['Make']));
  const model = stringValue(first(record, ['Model']));
  const camera = [make, model].filter((part): part is string => Boolean(part)).join(' ');
  const lens = stringValue(first(record, ['LensModel', 'Lens', 'LensInfo']));
  const software = stringValue(first(record, ['Software']));

  const cameraRows = compact([
    row('Camera', camera || null),
    row('Lens', lens),
    row('Software', software),
  ]);

  const exposure = formatExposure(first(record, ['ExposureTime', 'ShutterSpeedValue']));
  const aperture = formatAperture(first(record, ['FNumber', 'ApertureValue']));
  const isoRaw = numberValue(first(record, ['ISO', 'ISOSpeedRatings', 'PhotographicSensitivity']));
  const iso = isoRaw === null ? null : `ISO ${Math.round(isoRaw)}`;
  const focal = formatFocalLength(first(record, ['FocalLength']));
  const taken = formatDate(first(record, ['DateTimeOriginal', 'CreateDate', 'ModifyDate']));
  const orientationRaw = numberValue(first(record, ['Orientation']));
  const orientation = orientationRaw === null ? null : ORIENTATION[orientationRaw] ?? `Code ${orientationRaw}`;
  const colourSpaceRaw = numberValue(first(record, ['ColorSpace']));
  const colourSpace = colourSpaceRaw === 1 ? 'sRGB' : colourSpaceRaw === 2 ? 'Adobe RGB' : null;

  const captureRows = compact([
    row('Taken', taken),
    row('Exposure', exposure),
    row('Aperture', aperture),
    row('ISO', iso),
    row('Focal length', focal),
    row('Orientation', orientation),
    row('Colour space', colourSpace),
  ]);

  const groups: MetaGroup[] = [];
  if (captureRows.length > 0) groups.push({ title: 'Capture', rows: captureRows });
  if (cameraRows.length > 0) groups.push({ title: 'Camera', rows: cameraRows });

  const latitude = numberValue(first(record, ['latitude', 'GPSLatitude']));
  const longitude = numberValue(first(record, ['longitude', 'GPSLongitude']));
  const gps =
    latitude !== null && longitude !== null && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
      ? { latitude, longitude }
      : null;

  return { groups, gps };
}

const ICC_SIGNATURE = new TextEncoder().encode('ICC_PROFILE');
const ICCP_CHUNK = new TextEncoder().encode('iCCP');

function contains(haystack: Uint8Array, needle: Uint8Array): boolean {
  if (needle.length === 0 || haystack.length < needle.length) return false;
  const limit = haystack.length - needle.length;
  outer: for (let index = 0; index <= limit; index += 1) {
    for (let offset = 0; offset < needle.length; offset += 1) {
      if (haystack[index + offset] !== needle[offset]) continue outer;
    }
    return true;
  }
  return false;
}

/**
 * Cheap profile probe on the first bytes of the file. JPEG keeps ICC in APP2,
 * PNG in an iCCP chunk, WebP in an ICCP chunk.
 */
export function hasIccProfile(bytes: Uint8Array, mime: string): boolean {
  if (mime === 'image/png') return contains(bytes, ICCP_CHUNK);
  if (mime === 'image/webp') return contains(bytes, new TextEncoder().encode('ICCP'));
  return contains(bytes, ICC_SIGNATURE);
}

export function formatCoordinate(value: number): string {
  return value.toFixed(5);
}
