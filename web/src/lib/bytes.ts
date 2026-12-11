const UNITS = ['B', 'kB', 'MB', 'GB'] as const;

/**
 * Human-readable byte count using decimal units (1 kB = 1000 B), matching how
 * operating systems and browsers report downloaded file sizes.
 */
export function formatBytes(bytes: number, fractionDigits = 1): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1000) return `${Math.round(bytes)} B`;

  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1000;
    unit += 1;
  }

  const digits = value >= 100 ? 0 : fractionDigits;
  return `${value.toFixed(digits)} ${UNITS[unit]}`;
}

export type DeltaDirection = 'smaller' | 'larger' | 'same';

export type SizeDelta = {
  text: string;
  percent: number;
  direction: DeltaDirection;
};

/** Signed percentage change from original to result; original 0 yields null. */
export function formatDelta(originalBytes: number, resultBytes: number): SizeDelta | null {
  if (!Number.isFinite(originalBytes) || originalBytes <= 0) return null;
  if (!Number.isFinite(resultBytes) || resultBytes < 0) return null;

  const percent = ((resultBytes - originalBytes) / originalBytes) * 100;
  if (Math.abs(percent) < 0.1) return { text: 'same size', percent: 0, direction: 'same' };
  const rounded = Math.round(Math.abs(percent) * 10) / 10;
  if (percent < 0) return { text: `−${rounded.toFixed(1)}%`, percent, direction: 'smaller' };
  return { text: `+${rounded.toFixed(1)}%`, percent, direction: 'larger' };
}
