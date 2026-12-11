import { describe, expect, it } from 'vitest';
import { placeImage } from '../src/lib/pdf/layout';

describe('placeImage', () => {
  it('fits a landscape image inside A4 portrait and centres it', () => {
    const placed = placeImage(1200, 800, 'a4', 'portrait', 24);
    expect(placed.pageWidth).toBeCloseTo(595.28);
    expect(placed.pageHeight).toBeCloseTo(841.89);
    expect(placed.width).toBeCloseTo(547.28);
    expect(placed.height).toBeCloseTo(364.85, 1);
    expect(placed.x).toBeCloseTo(24);
    expect(placed.y).toBeCloseTo((841.89 - placed.height) / 2, 5);
  });

  it('swaps A4 dimensions for landscape', () => {
    const placed = placeImage(400, 400, 'a4', 'landscape', 0);
    expect(placed.pageWidth).toBeCloseTo(841.89);
    expect(placed.pageHeight).toBeCloseTo(595.28);
    expect(placed.width).toBeCloseTo(595.28);
    expect(placed.height).toBeCloseTo(595.28);
  });

  it('keeps Letter dimensions', () => {
    const placed = placeImage(100, 100, 'letter', 'portrait', 0);
    expect(placed.pageWidth).toBe(612);
    expect(placed.pageHeight).toBe(792);
  });

  it('fit-to-image adds the margin on every side', () => {
    expect(placeImage(300, 200, 'fit', 'landscape', 24)).toEqual({
      pageWidth: 348,
      pageHeight: 248,
      x: 24,
      y: 24,
      width: 300,
      height: 200,
    });
  });

  it('refuses an image with no pixels', () => {
    expect(() => placeImage(0, 200, 'a4', 'portrait', 12)).toThrow('no drawable pixels');
  });
});
