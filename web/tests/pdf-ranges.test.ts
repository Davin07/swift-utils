import { describe, expect, it } from 'vitest';
import {
  chunkPages,
  describePages,
  pageCountLabel,
  parseRanges,
  selectedPages,
} from '../src/lib/pdf/ranges';

describe('parseRanges', () => {
  it('expands ranges, single pages and open-ended ranges', () => {
    const parsed = parseRanges('1-3, 5, 8-', 9);
    expect(parsed).toEqual({ ok: true, groups: [[1, 2, 3], [5], [8, 9]] });
  });

  it('keeps the order the user wrote', () => {
    const parsed = parseRanges('5, 1-2', 5);
    expect(parsed).toEqual({ ok: true, groups: [[5], [1, 2]] });
  });

  it('refuses pages past the end, backwards ranges, zero and noise', () => {
    expect(parseRanges('1-9', 5)).toMatchObject({ ok: false, message: expect.stringContaining('5 pages') });
    expect(parseRanges('4-2', 5)).toMatchObject({ ok: false, message: expect.stringContaining('backwards') });
    expect(parseRanges('0', 5)).toMatchObject({ ok: false, message: 'Page numbers start at 1.' });
    expect(parseRanges('one', 5)).toMatchObject({ ok: false });
    expect(parseRanges('', 5)).toMatchObject({ ok: false });
  });
});

describe('selectedPages', () => {
  it('flattens ranges, keeps order and drops repeats', () => {
    expect(selectedPages('3, 1-2, 2', 5)).toEqual({ pages: [3, 1, 2] });
  });

  it('passes the range message through', () => {
    expect(selectedPages('1-3', 2)).toMatchObject({ message: expect.stringContaining('2 pages') });
  });
});

describe('chunkPages', () => {
  it('makes the last chunk short instead of padding it', () => {
    expect(chunkPages(7, 3)).toEqual([[1, 2, 3], [4, 5, 6], [7]]);
  });

  it('rejects a zero or fractional size', () => {
    expect(chunkPages(7, 0)).toEqual([]);
    expect(chunkPages(7, 2.5)).toEqual([]);
  });
});

describe('page labels', () => {
  it('collapses consecutive pages', () => {
    expect(describePages([1, 2, 3, 5, 7, 8])).toBe('1-3, 5, 7-8');
    expect(describePages([4])).toBe('4');
    expect(describePages([])).toBe('none');
  });

  it('uses a singular for one page', () => {
    expect(pageCountLabel(1)).toBe('1 page');
    expect(pageCountLabel(2)).toBe('2 pages');
  });
});
