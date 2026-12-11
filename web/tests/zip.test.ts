import { describe, expect, it } from 'vitest';
import { buildZip } from '../src/lib/zip';

describe('buildZip', () => {
  it('writes a ZIP archive containing each entry', async () => {
    const zip = await buildZip([
      { name: 'one.txt', data: new TextEncoder().encode('first file') },
      { name: 'two.txt', data: new TextEncoder().encode('second file') },
    ]);

    expect(zip.length).toBeGreaterThan(40);
    expect(Array.from(zip.subarray(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);

    const text = new TextDecoder('latin1').decode(zip);
    expect(text).toContain('one.txt');
    expect(text).toContain('two.txt');
  });
});
