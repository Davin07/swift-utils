/**
 * Builds a small, valid EXIF APP1 segment so tests and screenshots can show a
 * camera, a capture date and GPS coordinates without shipping a binary fixture.
 */
export function buildExifSegment(): Buffer {
  const make = Buffer.from('Canon\0', 'latin1');
  const model = Buffer.from('EOS 5D\0', 'latin1');
  const date = Buffer.from('2026:05:14 09:32:11\0', 'latin1');

  const ifd0Offset = 8;
  const ifd0Size = 2 + 4 * 12 + 4;
  const makeOffset = ifd0Offset + ifd0Size;
  const modelOffset = makeOffset + make.length;
  const dateOffset = modelOffset + model.length;
  const gpsOffset = dateOffset + date.length;
  const gpsSize = 2 + 4 * 12 + 4;
  const latitudeOffset = gpsOffset + gpsSize;
  const longitudeOffset = latitudeOffset + 24;

  const tiff = Buffer.alloc(longitudeOffset + 24);

  tiff.write('II', 0, 'latin1');
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(ifd0Offset, 4);

  tiff.writeUInt16LE(4, ifd0Offset);
  let entry = ifd0Offset + 2;

  const writeEntry = (tag: number, type: number, count: number, value: number) => {
    tiff.writeUInt16LE(tag, entry);
    tiff.writeUInt16LE(type, entry + 2);
    tiff.writeUInt32LE(count, entry + 4);
    tiff.writeUInt32LE(value, entry + 8);
    entry += 12;
  };

  writeEntry(0x010f, 2, make.length, makeOffset);
  writeEntry(0x0110, 2, model.length, modelOffset);
  writeEntry(0x0132, 2, date.length, dateOffset);
  writeEntry(0x8825, 4, 1, gpsOffset);
  tiff.writeUInt32LE(0, entry);

  make.copy(tiff, makeOffset);
  model.copy(tiff, modelOffset);
  date.copy(tiff, dateOffset);

  tiff.writeUInt16LE(4, gpsOffset);
  entry = gpsOffset + 2;

  tiff.writeUInt16LE(0x0001, entry);
  tiff.writeUInt16LE(2, entry + 2);
  tiff.writeUInt32LE(2, entry + 4);
  tiff.write('N\0', entry + 8, 'latin1');
  entry += 12;

  tiff.writeUInt16LE(0x0002, entry);
  tiff.writeUInt16LE(5, entry + 2);
  tiff.writeUInt32LE(3, entry + 4);
  tiff.writeUInt32LE(latitudeOffset, entry + 8);
  entry += 12;

  tiff.writeUInt16LE(0x0003, entry);
  tiff.writeUInt16LE(2, entry + 2);
  tiff.writeUInt32LE(2, entry + 4);
  tiff.write('W\0', entry + 8, 'latin1');
  entry += 12;

  tiff.writeUInt16LE(0x0004, entry);
  tiff.writeUInt16LE(5, entry + 2);
  tiff.writeUInt32LE(3, entry + 4);
  tiff.writeUInt32LE(longitudeOffset, entry + 8);
  entry += 12;

  tiff.writeUInt32LE(0, entry);

  const writeRational = (offset: number, numerator: number, denominator: number) => {
    tiff.writeUInt32LE(numerator, offset);
    tiff.writeUInt32LE(denominator, offset + 4);
  };

  writeRational(latitudeOffset, 51, 1);
  writeRational(latitudeOffset + 8, 30, 1);
  writeRational(latitudeOffset + 16, 0, 1);
  writeRational(longitudeOffset, 0, 1);
  writeRational(longitudeOffset + 8, 7, 1);
  writeRational(longitudeOffset + 16, 30, 1);

  const payload = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const segment = Buffer.alloc(4 + payload.length);
  segment.writeUInt16BE(0xffe1, 0);
  segment.writeUInt16BE(payload.length + 2, 2);
  payload.copy(segment, 4);
  return segment;
}

/** Inserts the APP1 segment directly after the JPEG SOI marker. */
export function appendExif(jpeg: Uint8Array): Buffer {
  const source = Buffer.from(jpeg);
  return Buffer.concat([source.subarray(0, 2), buildExifSegment(), source.subarray(2)]);
}
