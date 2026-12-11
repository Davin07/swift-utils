import { describe, expect, it } from 'vitest';
import { deriveFilename, extensionFor, stemOf, uniqueName } from '../src/lib/filename';

describe('stemOf', () => {
  it('drops the extension and unsafe characters', () => {
    expect(stemOf('Holiday Photo (1).JPG')).toBe('Holiday-Photo-1');
    expect(stemOf('dir/photo.png')).toBe('photo');
    expect(stemOf('.hidden')).toBe('hidden');
  });

  it('falls back when nothing usable remains', () => {
    expect(stemOf('***.png')).toBe('image');
  });
});

describe('deriveFilename', () => {
  it('appends the suffix and the target extension', () => {
    expect(deriveFilename('photo.jpeg', { suffix: 'compressed', extension: extensionFor('webp') })).toBe(
      'photo-compressed.webp',
    );
  });

  it('does not double the extension', () => {
    expect(deriveFilename('photo.png', { suffix: 'crop', extension: 'png' })).toBe('photo-crop.png');
  });

  it('sanitises the suffix', () => {
    expect(deriveFilename('photo.jpg', { suffix: '1080 px', extension: 'jpg' })).toBe('photo-1080-px.jpg');
  });
});

describe('uniqueName', () => {
  it('keeps the first name and numbers duplicates', () => {
    const taken = new Set<string>();
    expect(uniqueName('a.png', taken)).toBe('a.png');
    expect(uniqueName('a.png', taken)).toBe('a-2.png');
    expect(uniqueName('a.png', taken)).toBe('a-3.png');
  });

  it('handles names without an extension', () => {
    const taken = new Set(['readme']);
    expect(uniqueName('readme', taken)).toBe('readme-2');
  });
});
