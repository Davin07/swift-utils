import { useRef, useState } from 'react';
import { ControlRow } from '../../ControlRow';
import { DownloadButton } from '../../DownloadButton';
import { ErrorNote } from '../../ErrorNote';
import { Workbench } from '../../Workbench';
import { formatBytes } from '../../../lib/bytes';
import { deriveFilename } from '../../../lib/filename';
import { closeBitmap, decodeImageFile } from '../../../lib/image';
import { loadPdfLib } from '../../../lib/pdf/load';
import { placeImage, type Orientation, type PageSizeName } from '../../../lib/pdf/layout';
import { validateFile, type FileFamily } from '../../../lib/validate';
import { DropZone } from '../../DropZone';
import { errorMessage } from '../useImageSource';

type ImageEntry = { id: string; file: File; family: FileFamily };
type BuildResult = { bytes: Uint8Array; filename: string; pages: number };

const MAX_IMAGES = 40;
const MAX_TOTAL = 120 * 1024 * 1024;

function isPageSize(value: string): value is PageSizeName {
  return value === 'a4' || value === 'letter' || value === 'fit';
}

export function ImagesToPdfTool() {
  const [entries, setEntries] = useState<ImageEntry[]>([]);
  const [pageSize, setPageSize] = useState<PageSizeName>('a4');
  const [orientation, setOrientation] = useState<Orientation>('portrait');
  const [margin, setMargin] = useState('24');
  const [result, setResult] = useState<BuildResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const idRef = useRef(0);

  const addFiles = (files: File[]) => {
    setError(null);
    setResult(null);
    const additions: ImageEntry[] = [];
    const problems: string[] = [];
    let total = entries.reduce((sum, entry) => sum + entry.file.size, 0);
    let count = entries.length;

    for (const file of files) {
      if (count >= MAX_IMAGES) {
        problems.push(`${file.name}: the list is limited to ${MAX_IMAGES} images.`);
        continue;
      }
      if (total + file.size > MAX_TOTAL) {
        problems.push(`${file.name}: the total is limited to ${formatBytes(MAX_TOTAL)}.`);
        continue;
      }
      const verdict = validateFile(file);
      if (!verdict.ok) {
        problems.push(`${file.name}: ${verdict.message}`);
        continue;
      }
      if (verdict.family !== 'jpeg' && verdict.family !== 'png' && verdict.family !== 'webp') {
        problems.push(`${file.name}: only JPEG, PNG and WebP images can go onto a page.`);
        continue;
      }
      additions.push({ id: `f${(idRef.current += 1)}`, file, family: verdict.family });
      total += file.size;
      count += 1;
    }

    if (additions.length > 0) setEntries((current) => [...current, ...additions]);
    if (problems.length > 0) setError(problems.join(' '));
  };

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= entries.length) return;
    setEntries((current) => {
      const next = [...current];
      const [moved] = next.splice(index, 1);
      if (moved) next.splice(target, 0, moved);
      return next;
    });
    setResult(null);
  };

  const remove = (id: string) => {
    setEntries((current) => current.filter((entry) => entry.id !== id));
    setResult(null);
  };

  const build = async () => {
    if (busy || entries.length === 0) return;
    setBusy(true);
    setError(null);
    setResult(null);
    const marginValue = Math.min(144, Math.max(0, Number.parseInt(margin, 10) || 0));

    try {
      const { PDFDocument } = await loadPdfLib();
      const output = await PDFDocument.create();

      for (const [index, entry] of entries.entries()) {
        setProgress(`Placing image ${index + 1} of ${entries.length}…`);
        let bitmap: ImageBitmap | null = null;
        try {
          bitmap = await decodeImageFile(entry.file);
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const context = canvas.getContext('2d');
          if (!context) throw new Error('This browser did not provide a 2D canvas.');
          context.drawImage(bitmap, 0, 0);

          const useJpeg = entry.family === 'jpeg';
          const encoded = Promise.withResolvers<Blob>();
          canvas.toBlob(
            (value) => (value ? encoded.resolve(value) : encoded.reject(new Error('The image could not be prepared.'))),
            useJpeg ? 'image/jpeg' : 'image/png',
            useJpeg ? 0.92 : undefined,
          );
          const blob = await encoded.promise;
          const data = new Uint8Array(await blob.arrayBuffer());
          const embedded = useJpeg ? await output.embedJpg(data) : await output.embedPng(data);
          const placement = placeImage(
            embedded.width,
            embedded.height,
            pageSize,
            orientation,
            marginValue,
          );
          const page = output.addPage([placement.pageWidth, placement.pageHeight]);
          page.drawImage(embedded, {
            x: placement.x,
            y: placement.y,
            width: placement.width,
            height: placement.height,
          });
        } finally {
          closeBitmap(bitmap);
        }
      }

      const bytes = await output.save({ useObjectStreams: true });
      setResult({
        bytes,
        filename: deriveFilename(entries[0]!.file.name, { suffix: 'images', extension: 'pdf' }),
        pages: output.getPageCount(),
      });
      setProgress('');
    } catch (cause) {
      setError(errorMessage(cause));
      setProgress('');
    } finally {
      setBusy(false);
    }
  };

  const totalBytes = entries.reduce((sum, entry) => sum + entry.file.size, 0);

  return (
    <Workbench
      stageLabel="Images to PDF"
      controls={
        <>
          <ControlRow label="Page size" htmlFor="pdf-pagesize" hint="Fit keeps each image's own dimensions plus the margin.">
            <select
              id="pdf-pagesize"
              className="select"
              value={pageSize}
              disabled={busy}
              onChange={(event) => {
                if (isPageSize(event.target.value)) setPageSize(event.target.value);
                setResult(null);
              }}
            >
              <option value="a4">A4</option>
              <option value="letter">Letter</option>
              <option value="fit">Fit to image</option>
            </select>
          </ControlRow>

          <ControlRow label="Orientation" htmlFor="pdf-orientation" hint="Ignored by fit to image.">
            <select
              id="pdf-orientation"
              className="select"
              value={orientation}
              disabled={busy || pageSize === 'fit'}
              onChange={(event) => {
                setOrientation(event.target.value === 'landscape' ? 'landscape' : 'portrait');
                setResult(null);
              }}
            >
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </select>
          </ControlRow>

          <ControlRow label="Margin" htmlFor="pdf-margin" value={`${Math.max(0, Number.parseInt(margin, 10) || 0)} pt`} hint="0 to 144 points, about 2 inches.">
            <input
              id="pdf-margin"
              className="input input-number"
              type="number"
              inputMode="numeric"
              min={0}
              max={144}
              value={margin}
              disabled={busy}
              onChange={(event) => {
                setMargin(event.target.value);
                setResult(null);
              }}
            />
          </ControlRow>

          <button type="button" className="btn btn-primary" disabled={busy || entries.length === 0} onClick={() => void build()}>
            {busy ? 'Building…' : `Build PDF from ${entries.length} ${entries.length === 1 ? 'image' : 'images'}`}
          </button>
          <DownloadButton
            blob={result?.bytes ?? null}
            filename={result?.filename ?? 'images.pdf'}
            label="Download PDF"
            mime="application/pdf"
            disabled={busy}
            variant="secondary"
          />
          {error ? <ErrorNote title="The PDF was not built" message={error} /> : null}
          {progress ? (
            <p className="note" role="status">
              {progress}
            </p>
          ) : null}
          <p className="note">
            Each image is decoded by the browser, drawn onto a white canvas and re-encoded before it is embedded, so
            EXIF rotation is applied and WebP works. One image per page.
          </p>
        </>
      }
    >
      <DropZone
        label="Drop images or choose files"
        hint={`JPEG, PNG or WebP. Up to ${MAX_IMAGES} images and ${formatBytes(MAX_TOTAL)}.`}
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        multiple
        disabled={busy}
        onFiles={addFiles}
      />

      {entries.length > 0 ? (
        <>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {entries.map((entry, index) => (
              <li className="batch-row" key={entry.id}>
                <div className="batch-body">
                  <p className="batch-name">
                    {index + 1}. {entry.file.name}
                  </p>
                  <p className="batch-bytes">{formatBytes(entry.file.size)}</p>
                </div>
                <div className="batch-side">
                  <button
                    type="button"
                    className="btn btn-secondary btn-small"
                    aria-label={`Move ${entry.file.name} earlier`}
                    disabled={busy || index === 0}
                    onClick={() => move(index, -1)}
                  >
                    Up
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-small"
                    aria-label={`Move ${entry.file.name} later`}
                    disabled={busy || index === entries.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    Down
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-small"
                    aria-label={`Remove ${entry.file.name}`}
                    disabled={busy}
                    onClick={() => remove(entry.id)}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div className="totals">
            <span>{entries.length} images in</span>
            <span>
              Source <span className="mono">{formatBytes(totalBytes)}</span>
            </span>
            <span>
              Output{' '}
              <span className="mono">{result ? `${result.pages} pages · ${formatBytes(result.bytes.length)}` : '—'}</span>
            </span>
          </div>
        </>
      ) : (
        <p className="note">Images appear here in page order after you add them.</p>
      )}
    </Workbench>
  );
}

export default ImagesToPdfTool;
