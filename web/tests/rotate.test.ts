import { describe, expect, it } from 'vitest';
import { normalizeQuarter, quarterDirection, rotatedBounds } from '../src/lib/rotate';

describe('normalizeQuarter', () => {
  it('snaps to the four quarter turns', () => {
    expect(normalizeQuarter(0)).toBe(0);
    expect(normalizeQuarter(89)).toBe(90);
    expect(normalizeQuarter(181)).toBe(180);
    expect(normalizeQuarter(-90)).toBe(270);
    expect(normalizeQuarter(360)).toBe(0);
  });
});

describe('quarterDirection', () => {
  it('turns both ways and wraps', () => {
    expect(quarterDirection(0, 'left')).toBe(270);
    expect(quarterDirection(270, 'right')).toBe(0);
    expect(quarterDirection(90, 'right')).toBe(180);
  });
});

describe('rotatedBounds', () => {
  it('swaps dimensions at a quarter turn', () => {
    expect(rotatedBounds(100, 50, 90)).toEqual({ width: 50, height: 100 });
    expect(rotatedBounds(100, 50, 180)).toEqual({ width: 100, height: 50 });
  });

  it('grows the canvas for a diagonal', () => {
    expect(rotatedBounds(100, 50, 45)).toEqual({ width: 107, height: 107 });
  });
});
