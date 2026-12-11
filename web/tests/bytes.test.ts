import { describe, expect, it } from 'vitest';
import { formatBytes, formatDelta } from '../src/lib/bytes';

describe('formatBytes', () => {
  it('keeps small files in bytes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(999)).toBe('999 B');
  });

  it('uses decimal units', () => {
    expect(formatBytes(1000)).toBe('1.0 kB');
    expect(formatBytes(1_500_000)).toBe('1.5 MB');
    expect(formatBytes(2_400_000_000)).toBe('2.4 GB');
  });

  it('drops decimals above one hundred units', () => {
    expect(formatBytes(150_000)).toBe('150 kB');
  });

  it('returns a dash for unusable input', () => {
    expect(formatBytes(Number.NaN)).toBe('—');
    expect(formatBytes(-1)).toBe('—');
  });
});

describe('formatDelta', () => {
  it('reports a saving with a true minus sign', () => {
    const delta = formatDelta(1000, 620);
    expect(delta?.text).toBe('−38.0%');
    expect(delta?.direction).toBe('smaller');
  });

  it('reports growth with a plus sign', () => {
    expect(formatDelta(1000, 1250)?.text).toBe('+25.0%');
  });

  it('calls sub-tenth-percent changes the same size', () => {
    const delta = formatDelta(10_000, 10_005);
    expect(delta?.text).toBe('same size');
    expect(delta?.direction).toBe('same');
  });

  it('returns null without a usable original', () => {
    expect(formatDelta(0, 10)).toBeNull();
    expect(formatDelta(Number.NaN, 10)).toBeNull();
  });
});
