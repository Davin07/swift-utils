import { zip } from 'fflate';

export type ZipEntry = { name: string; data: Uint8Array };

export function buildZip(entries: ZipEntry[]): Promise<Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  for (const entry of entries) files[entry.name] = entry.data;

  const { promise, resolve, reject } = Promise.withResolvers<Uint8Array>();
  zip(files, { level: 6 }, (error, data) => {
    if (error) reject(error);
    else resolve(data);
  });
  return promise;
}
