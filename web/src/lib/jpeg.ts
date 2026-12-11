const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const APP1 = 0xe1;
const APP13 = 0xed;
const COM = 0xfe;

const DROPPED: Record<number, string> = {
  [APP1]: 'EXIF / XMP',
  [APP13]: 'IPTC',
  [COM]: 'comment',
};

export type JpegStripResult = {
  bytes: Uint8Array;
  removed: string[];
};

function readUint16(bytes: Uint8Array, offset: number): number {
  const high = bytes[offset];
  const low = bytes[offset + 1];
  if (high === undefined || low === undefined) return -1;
  return (high << 8) | low;
}

export function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === SOI;
}

/**
 * Removes metadata segments from a JPEG without touching the compressed scan.
 * The image data is copied byte for byte, so this is lossless; the embedded
 * ICC colour profile is kept so colours do not shift.
 */
export function stripJpegMetadata(input: Uint8Array): JpegStripResult {
  if (!isJpeg(input)) {
    throw new Error('Not a JPEG file.');
  }

  const chunks: Uint8Array[] = [input.subarray(0, 2)];
  const removed: string[] = [];
  let total = 2;
  let position = 2;

  while (position + 1 < input.length) {
    if (input[position] !== 0xff) {
      // A malformed stream: keep the remainder untouched rather than lose data.
      const tail = input.subarray(position);
      chunks.push(tail);
      total += tail.length;
      position = input.length;
      break;
    }

    let markerPosition = position;
    while (markerPosition + 1 < input.length && input[markerPosition + 1] === 0xff) {
      markerPosition += 1;
    }

    const marker = input[markerPosition + 1];
    if (marker === undefined) break;

    if (marker === EOI) {
      const tail = input.subarray(position);
      chunks.push(tail);
      total += tail.length;
      position = input.length;
      break;
    }

    if (marker === SOS) {
      const tail = input.subarray(position);
      chunks.push(tail);
      total += tail.length;
      position = input.length;
      break;
    }

    const standalone = marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7);
    if (standalone) {
      const segment = input.subarray(position, markerPosition + 2);
      chunks.push(segment);
      total += segment.length;
      position = markerPosition + 2;
      continue;
    }

    const length = readUint16(input, markerPosition + 2);
    if (length < 2 || markerPosition + 2 + length > input.length) {
      const tail = input.subarray(position);
      chunks.push(tail);
      total += tail.length;
      position = input.length;
      break;
    }

    const segmentEnd = markerPosition + 2 + length;
    const label = DROPPED[marker];
    if (label) {
      if (!removed.includes(label)) removed.push(label);
    } else {
      const segment = input.subarray(position, segmentEnd);
      chunks.push(segment);
      total += segment.length;
    }
    position = segmentEnd;
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }

  return { bytes: out, removed };
}

/** True when a JPEG still carries an EXIF or XMP APP1 payload. */
export function hasExifPayload(bytes: Uint8Array): boolean {
  if (!isJpeg(bytes)) return false;

  let position = 2;
  while (position + 3 < bytes.length) {
    if (bytes[position] !== 0xff) return false;
    let markerPosition = position;
    while (markerPosition + 1 < bytes.length && bytes[markerPosition + 1] === 0xff) markerPosition += 1;
    const marker = bytes[markerPosition + 1];
    if (marker === undefined || marker === SOS || marker === EOI) return false;
    const standalone = marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7);
    if (standalone) {
      position = markerPosition + 2;
      continue;
    }

    const length = readUint16(bytes, markerPosition + 2);
    if (length < 2) return false;
    const payloadStart = markerPosition + 4;
    const segmentEnd = markerPosition + 2 + length;
    if (segmentEnd > bytes.length) return false;

    if (marker === APP1) {
      const signature = new TextDecoder('latin1').decode(bytes.subarray(payloadStart, Math.min(payloadStart + 29, segmentEnd)));
      if (signature.startsWith('Exif') || signature.startsWith('http://ns.adobe.com/xap/')) return true;
    }
    position = segmentEnd;
  }
  return false;
}
