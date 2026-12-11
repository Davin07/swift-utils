import { describe, expect, it } from 'vitest';
import { fileFamily, MAX_FILE_BYTES, sourceFormat, validateFile } from '../src/lib/validate';

const meta = (name: string, type: string, size = 10_000) => ({ name, type, size });

describe('fileFamily', () => {
  it('trusts the MIME type first', () => {
    expect(fileFamily(meta('photo.bin', 'image/png'))).toBe('png');
    expect(fileFamily(meta('photo.heic', 'image/jpeg'))).toBe('jpeg');
  });

  it('falls back to the extension when the MIME type is empty', () => {
    expect(fileFamily(meta('photo.CR2', ''))).toBe('raw');
    expect(fileFamily(meta('photo.avif', ''))).toBe('avif');
  });
});

describe('validateFile', () => {
  it('accepts a JPEG', () => {
    const verdict = validateFile(meta('photo.jpg', 'image/jpeg'));
    expect(verdict.ok).toBe(true);
    if (verdict.ok) expect(verdict.family).toBe('jpeg');
  });

  it('rejects HEIC with a nameable reason', () => {
    const verdict = validateFile(meta('IMG_0001.heic', 'image/heic'));
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) {
      expect(verdict.reason).toBe('heic');
      expect(verdict.message).toContain('JPEG or PNG');
    }
  });

  it('rejects RAW files', () => {
    const verdict = validateFile(meta('shot.nef', 'application/octet-stream'));
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe('raw');
  });

  it('rejects SVG rather than drawing it', () => {
    const verdict = validateFile(meta('logo.svg', 'image/svg+xml'));
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe('vector');
  });

  it('rejects unknown files and oversized files', () => {
    expect(validateFile(meta('notes.txt', 'text/plain')).ok).toBe(false);
    const large = validateFile(meta('huge.png', 'image/png', MAX_FILE_BYTES + 1));
    expect(large.ok).toBe(false);
    if (!large.ok) expect(large.reason).toBe('too-large');
  });
});

describe('sourceFormat', () => {
  it('keeps the formats the browser can encode', () => {
    expect(sourceFormat('jpeg')).toBe('jpeg');
    expect(sourceFormat('webp')).toBe('webp');
    expect(sourceFormat('avif')).toBe('avif');
  });

  it('falls back to PNG for everything else', () => {
    expect(sourceFormat('gif')).toBe('png');
    expect(sourceFormat('bmp')).toBe('png');
  });
});
