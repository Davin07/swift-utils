export type Rect = { x: number; y: number; width: number; height: number };
export type Bounds = { width: number; height: number };
export type Handle = 'nw' | 'ne' | 'sw' | 'se';

export const MIN_CROP = 16;

export function clampRect(rect: Rect, bounds: Bounds): Rect {
  const width = Math.min(Math.max(MIN_CROP, rect.width), bounds.width);
  const height = Math.min(Math.max(MIN_CROP, rect.height), bounds.height);
  const x = Math.min(Math.max(0, rect.x), Math.max(0, bounds.width - width));
  const y = Math.min(Math.max(0, rect.y), Math.max(0, bounds.height - height));
  return { x, y, width, height };
}

/** Largest centred rectangle with the given width/height ratio. */
export function fitRatio(bounds: Bounds, ratio: number): Rect {
  if (!Number.isFinite(ratio) || ratio <= 0) {
    return { x: 0, y: 0, width: bounds.width, height: bounds.height };
  }

  let width = bounds.width;
  let height = width / ratio;
  if (height > bounds.height) {
    height = bounds.height;
    width = height * ratio;
  }

  return {
    x: (bounds.width - width) / 2,
    y: (bounds.height - height) / 2,
    width,
    height,
  };
}

export function moveRect(rect: Rect, dx: number, dy: number, bounds: Bounds): Rect {
  return clampRect({ ...rect, x: rect.x + dx, y: rect.y + dy }, bounds);
}

type Anchor = { x: number; y: number; handle: Handle };

function anchorFor(rect: Rect, handle: Handle): Anchor {
  switch (handle) {
    case 'nw':
      return { x: rect.x + rect.width, y: rect.y + rect.height, handle };
    case 'ne':
      return { x: rect.x, y: rect.y + rect.height, handle };
    case 'sw':
      return { x: rect.x + rect.width, y: rect.y, handle };
    case 'se':
      return { x: rect.x, y: rect.y, handle };
  }
}

/**
 * Drags one corner while the opposite corner stays put. With a ratio, the
 * box keeps that ratio and stays inside the image.
 */
export function resizeRect(
  rect: Rect,
  handle: Handle,
  deltaX: number,
  deltaY: number,
  bounds: Bounds,
  ratio: number | null,
): Rect {
  const anchor = anchorFor(rect, handle);
  const originalCornerX = handle === 'nw' || handle === 'sw' ? rect.x : rect.x + rect.width;
  const originalCornerY = handle === 'nw' || handle === 'ne' ? rect.y : rect.y + rect.height;
  let cornerX = originalCornerX + deltaX;
  let cornerY = originalCornerY + deltaY;

  const maxWidth = handle === 'nw' || handle === 'sw' ? anchor.x : bounds.width - anchor.x;
  const maxHeight = handle === 'nw' || handle === 'ne' ? anchor.y : bounds.height - anchor.y;

  let width = Math.min(Math.max(MIN_CROP, Math.abs(cornerX - anchor.x)), maxWidth);
  let height = Math.min(Math.max(MIN_CROP, Math.abs(cornerY - anchor.y)), maxHeight);

  if (ratio !== null && ratio > 0) {
    width = Math.max(width, MIN_CROP);
    height = width / ratio;
    if (height > maxHeight) {
      height = Math.max(maxHeight, MIN_CROP);
      width = height * ratio;
    }
    if (width > maxWidth) {
      width = Math.max(maxWidth, MIN_CROP);
      height = width / ratio;
    }
  }

  if (width > maxWidth) width = Math.max(maxWidth, MIN_CROP);
  if (height > maxHeight) height = Math.max(maxHeight, MIN_CROP);

  const x = handle === 'nw' || handle === 'sw' ? anchor.x - width : anchor.x;
  const y = handle === 'nw' || handle === 'ne' ? anchor.y - height : anchor.y;

  return clampRect({ x, y, width, height }, bounds);
}

export function ratioOf(preset: string): number | null {
  switch (preset) {
    case '1:1':
      return 1;
    case '4:5':
      return 4 / 5;
    case '16:9':
      return 16 / 9;
    case '9:16':
      return 9 / 16;
    default:
      return null;
  }
}
