/** Decodes a user file into an ImageBitmap, honouring EXIF orientation when supported. */
export async function decodeImageFile(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    try {
      return await createImageBitmap(file);
    } catch {
      throw new Error('The browser could not decode this image. It may be damaged or in an unsupported format.');
    }
  }
}

export function closeBitmap(bitmap: ImageBitmap | null | undefined): void {
  if (!bitmap) return;
  try {
    bitmap.close();
  } catch {
    // Some browser builds expose close() but throw on already detached bitmaps.
  }
}

/** Reads a file as bytes without copying it into a data URL. */
export async function readBytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

/** Copies bytes into an ArrayBuffer-backed blob, which every browser accepts. */
export function bytesToBlob(bytes: Uint8Array, type: string): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type });
}

export function downloadBlob(blob: Blob | Uint8Array, filename: string, mime?: string): void {
  const body: Blob = blob instanceof Uint8Array ? bytesToBlob(blob, mime ?? 'application/octet-stream') : blob;
  const url = URL.createObjectURL(body);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
