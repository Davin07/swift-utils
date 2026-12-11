import { describe, expect, it } from 'vitest';
import { clampQuality, isOutputFormat, MIME_BY_FORMAT } from '../src/lib/encode';

describe('isOutputFormat', () => {
  it('accepts the four encodable formats', () => {
    for (const format of ['jpeg', 'png', 'webp', 'avif']) {
      expect(isOutputFormat(format)).toBe(true);
    }
  });

  it('rejects other strings', () => {
    expect(isOutputFormat('gif')).toBe(false);
    expect(isOutputFormat('')).toBe(false);
  });
});

describe('clampQuality', () => {
  it('keeps quality inside the encoder range', () => {
    expect(clampQuality(0)).toBe(0.05);
    expect(clampQuality(0.6)).toBe(0.6);
    expect(clampQuality(2)).toBe(1);
  });

  it('falls back for non-finite input', () => {
    expect(clampQuality(Number.NaN)).toBe(0.8);
  });
});

describe('MIME_BY_FORMAT', () => {
  it('maps each format to a browser MIME type', () => {
    expect(MIME_BY_FORMAT.jpeg).toBe('image/jpeg');
    expect(MIME_BY_FORMAT.avif).toBe('image/avif');
  });
});
