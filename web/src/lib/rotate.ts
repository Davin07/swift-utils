export type Quarter = 0 | 90 | 180 | 270;

export function normalizeQuarter(degrees: number): Quarter {
  const normalized = ((Math.round(degrees / 90) * 90) % 360 + 360) % 360;
  if (normalized === 90) return 90;
  if (normalized === 180) return 180;
  if (normalized === 270) return 270;
  return 0;
}

export function quarterDirection(degrees: number, direction: 'left' | 'right'): Quarter {
  return normalizeQuarter(degrees + (direction === 'right' ? 90 : -90));
}

/** Canvas size needed for a bitmap rotated by any angle, without cropping it. */
export function rotatedBounds(width: number, height: number, angleDegrees: number): { width: number; height: number } {
  const radians = (angleDegrees * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  // A quarter turn leaves a 1e-15 residue in cos; the epsilon keeps 50 from
  // growing to 51 pixels.
  return {
    width: Math.max(1, Math.ceil(width * cos + height * sin - 1e-9)),
    height: Math.max(1, Math.ceil(width * sin + height * cos - 1e-9)),
  };
}

export function offsetWithinImage(
  index: number,
  imageExtent: number,
  viewExtent: number,
): { start: number; size: number } {
  if (viewExtent >= imageExtent) return { start: 0, size: imageExtent };
  const start = Math.min(Math.max(0, index - viewExtent / 2), imageExtent - viewExtent);
  return { start, size: viewExtent };
}
