import { describe, expect, it } from 'vitest';
import { clampRect, fitRatio, moveRect, ratioOf, resizeRect } from '../src/lib/crop';

const bounds = { width: 1200, height: 800 };

describe('fitRatio', () => {
  it('centres a square inside a landscape image', () => {
    expect(fitRatio(bounds, 1)).toEqual({ x: 200, y: 0, width: 800, height: 800 });
  });

  it('centres a wide rectangle', () => {
    expect(fitRatio(bounds, 2)).toEqual({ x: 0, y: 100, width: 1200, height: 600 });
  });

  it('treats an unusable ratio as the full image', () => {
    expect(fitRatio(bounds, 0)).toEqual({ x: 0, y: 0, width: 1200, height: 800 });
  });
});

describe('clampRect', () => {
  it('pulls a rectangle back inside the image', () => {
    expect(clampRect({ x: -40, y: 700, width: 400, height: 400 }, bounds)).toEqual({
      x: 0,
      y: 400,
      width: 400,
      height: 400,
    });
  });

  it('never shrinks below the minimum', () => {
    expect(clampRect({ x: 0, y: 0, width: 2, height: 2 }, bounds)).toEqual({
      x: 0,
      y: 0,
      width: 16,
      height: 16,
    });
  });
});

describe('moveRect', () => {
  it('moves and clamps', () => {
    const moved = moveRect({ x: 100, y: 100, width: 400, height: 400 }, 900, -200, bounds);
    expect(moved.x).toBe(800);
    expect(moved.y).toBe(0);
  });
});

describe('resizeRect', () => {
  it('resizes from the south-east corner without leaving the image', () => {
    const resized = resizeRect({ x: 0, y: 0, width: 400, height: 300 }, 'se', 200, 100, bounds, null);
    expect(resized).toEqual({ x: 0, y: 0, width: 600, height: 400 });
  });

  it('keeps a ratio when one is given', () => {
    const resized = resizeRect({ x: 100, y: 100, width: 300, height: 300 }, 'se', 100, 100, bounds, 1);
    expect(resized.width).toBeCloseTo(resized.height, 6);
    expect(resized.width).toBe(400);
  });

  it('resizes from the north-west corner around a fixed anchor', () => {
    const resized = resizeRect({ x: 300, y: 200, width: 400, height: 300 }, 'nw', -100, -50, bounds, null);
    expect(resized).toEqual({ x: 200, y: 150, width: 500, height: 350 });
  });
});

describe('ratioOf', () => {
  it('maps the presets and returns null for free', () => {
    expect(ratioOf('1:1')).toBe(1);
    expect(ratioOf('16:9')).toBeCloseTo(16 / 9);
    expect(ratioOf('free')).toBeNull();
  });
});
