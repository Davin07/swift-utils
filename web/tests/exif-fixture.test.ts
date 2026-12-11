import { describe, expect, it } from 'vitest';
import { parse } from 'exifr';
import { appendExif, buildExifSegment } from '../fixtures/exif';

const emptyJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

describe('EXIF fixture', () => {
  it('is a valid APP1 segment directly after SOI', () => {
    const exif = appendExif(emptyJpeg);
    expect(exif[0]).toBe(0xff);
    expect(exif[1]).toBe(0xd8);
    expect(exif[2]).toBe(0xff);
    expect(exif[3]).toBe(0xe1);
    const declaredLength = exif.readUInt16BE(4);
    expect(declaredLength).toBe(buildExifSegment().length - 2);
  });

  it('parses with exifr, including camera and GPS', async () => {
    const exif = appendExif(emptyJpeg);
    const parsed: unknown = await parse(exif, { tiff: true, exif: true, gps: true, mergeOutput: true });
    expect(parsed).toBeTypeOf('object');
    if (parsed && typeof parsed === 'object') {
      const record = parsed as Record<string, unknown>;
      expect(record.Model).toBe('EOS 5D');
      expect(record.Make).toBe('Canon');
      expect(record.latitude).toBeCloseTo(51.5, 5);
      expect(record.longitude).toBeCloseTo(-0.125, 5);
    }
  });
});
