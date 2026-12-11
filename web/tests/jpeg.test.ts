import { describe, expect, it } from 'vitest';
import { hasExifPayload, isJpeg, stripJpegMetadata } from '../src/lib/jpeg';

function segment(marker: number, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(4 + payload.length);
  out[0] = 0xff;
  out[1] = marker;
  const length = payload.length + 2;
  out[2] = (length >> 8) & 0xff;
  out[3] = length & 0xff;
  out.set(payload, 4);
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

const text = (value: string) => new TextEncoder().encode(value);

function buildJpeg(): { bytes: Uint8Array; app1Length: number } {
  const jfif = segment(0xe0, concat(text('JFIF\0'), new Uint8Array([1, 1, 0])));
  const exifPayload = concat(text('Exif\0\0'), new Uint8Array([1, 2, 3, 4, 5, 6]));
  const app1 = segment(0xe1, exifPayload);
  const icc = segment(0xe2, concat(text('ICC_PROFILE\0'), new Uint8Array([9, 9, 9])));
  const comment = segment(0xfe, text('a comment'));
  const scan = new Uint8Array([0x01, 0x02, 0x03, 0x04, 0x05]);
  const sos = segment(0xda, new Uint8Array([1, 2, 3, 4, 5, 6]));
  const bytes = concat(
    new Uint8Array([0xff, 0xd8]),
    jfif,
    app1,
    icc,
    comment,
    sos,
    scan,
    new Uint8Array([0xff, 0xd9]),
  );
  return { bytes, app1Length: app1.length + comment.length };
}

describe('stripJpegMetadata', () => {
  it('removes EXIF and comments, keeps the colour profile and scan bytes', () => {
    const { bytes, app1Length } = buildJpeg();
    expect(isJpeg(bytes)).toBe(true);
    expect(hasExifPayload(bytes)).toBe(true);

    const stripped = stripJpegMetadata(bytes);
    expect(stripped.removed).toContain('EXIF / XMP');
    expect(stripped.removed).toContain('comment');
    expect(stripped.bytes.length).toBe(bytes.length - app1Length);
    expect(hasExifPayload(stripped.bytes)).toBe(false);

    const iccIndex = (source: Uint8Array) =>
      source.findIndex((value, index) => value === 0x49 && source[index + 1] === 0x43 && source[index + 2] === 0x43);
    expect(iccIndex(stripped.bytes)).toBeGreaterThan(0);

    const tail = stripped.bytes.subarray(stripped.bytes.length - 7);
    expect(Array.from(tail)).toEqual([0x01, 0x02, 0x03, 0x04, 0x05, 0xff, 0xd9]);
  });

  it('is lossless on a JPEG with no metadata', () => {
    const jfif = segment(0xe0, concat(text('JFIF\0'), new Uint8Array([1, 1, 0])));
    const sos = segment(0xda, new Uint8Array([1, 2]));
    const bytes = concat(new Uint8Array([0xff, 0xd8]), jfif, sos, new Uint8Array([7, 7]), new Uint8Array([0xff, 0xd9]));
    const stripped = stripJpegMetadata(bytes);
    expect(stripped.removed).toEqual([]);
    expect(Array.from(stripped.bytes)).toEqual(Array.from(bytes));
  });

  it('refuses a non-JPEG', () => {
    expect(() => stripJpegMetadata(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toThrow('Not a JPEG file.');
  });
});
