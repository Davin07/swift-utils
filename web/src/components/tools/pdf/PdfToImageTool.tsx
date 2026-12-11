import { useEffect, useState } from 'react';
import { ControlRow } from '../../ControlRow';
import { DownloadButton } from '../../DownloadButton';
import { ErrorNote } from '../../ErrorNote';
import { Workbench } from '../../Workbench';
import { formatBytes } from '../../../lib/bytes';
import { stemOf } from '../../../lib/filename';
import { openPdfJsDocument } from '../../../lib/pdf/load';
import { canvasToBlob, renderPageToCanvas } from '../../../lib/pdf/render';
import { explainPdfError } from '../../../lib/pdf/validate';
import { buildZip, type ZipEntry } from '../../../lib/zip';
import { PdfDropZone } from './PdfParts';
import { usePdfSource } from './usePdfSource';

type OutputFormat = 'png' | 'jpeg';
type RenderedPage = { name: string; bytes: Uint8Array; width: number; height: number };
type RenderResult = { files: RenderedPage[]; zip: Uint8Array | null; first: Blob | null };

const MAX_PIXELS = 40_000_000;


export function PdfToImageTool() {
  const { state, load, reset } = usePdfSource();
  const [format, setFormat] = useState<OutputFormat>('png');
  const [dpi, setDpi] = useState(150);
  const [from, setFrom] = useState('1');
  const [to, setTo] = useState('1');
  const [result, setResult] = useState<RenderResult | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');

  const ready = state.kind === 'ready' ? state : null;

  useEffect(() => {
    if (ready) {
      setFrom('1');
      setTo(String(ready.pageCount));
    }
  }, [ready]);

  useEffect(() => {
    if (!result?.first) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(result.first);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [result]);

  const render = async () => {
    if (!ready || busy) return;
    setError(null);
    setResult(null);

    const start = Number.parseInt(from, 10);
    const end = Number.parseInt(to, 10);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 1 || end < start) {
      setError('Choose a valid page range. The first page must be 1 or higher and no later than the last.');
      return;
    }
    if (end > ready.pageCount) {
      setError(`The document has ${ready.pageCount} ${ready.pageCount === 1 ? 'page' : 'pages'}; the range goes past the end.`);
      return;
    }
    if (end - start + 1 > 50) {
      setError('Render at most 50 pages at a time. Narrow the range first.');
      return;
    }

    setBusy(true);
    try {
      const document = await openPdfJsDocument(ready.bytes);
      const baseName = stemOf(ready.file.name);
      const extension = format === 'png' ? 'png' : 'jpg';
      const type = format === 'png' ? 'image/png' : 'image/jpeg';
      const files: RenderedPage[] = [];
      let first: Blob | null = null;

      try {
        for (let page = start; page <= end; page += 1) {
          setProgress(`Rendering page ${page} of ${end}…`);
          const scale = dpi / 72;
          const canvas = await renderPageToCanvas(document, page, scale, MAX_PIXELS);
          const blob = await canvasToBlob(canvas, type, format === 'jpeg' ? 0.92 : undefined);
          const bytes = new Uint8Array(await blob.arrayBuffer());
          files.push({
            name: `${baseName}-page-${page}.${extension}`,
            bytes,
            width: canvas.width,
            height: canvas.height,
          });
          if (!first) first = blob;
        }
      } finally {
        await document.destroy();
      }

      const zip = files.length > 1 ? await buildZip(files.map((file): ZipEntry => ({ name: file.name, data: file.bytes }))) : null;
      setResult({ files, zip, first });
      setProgress('');
    } catch (cause) {
      setError(explainPdfError(cause));
      setProgress('');
    } finally {
      setBusy(false);
    }
  };

  const single = result && result.files.length === 1 ? result.files[0] : null;
  const download = result ? (result.zip ?? single?.bytes ?? null) : null;
  const downloadName = result?.zip
    ? `${stemOf(ready?.file.name ?? 'document')}-pages.zip`
    : (single?.name ?? 'page.png');

  return (
    <Workbench
      stageLabel="PDF page render"
      controls={
        <>
          <ControlRow label="Image format" htmlFor="pdf-image-format" hint="PNG is lossless; JPEG is smaller for photos.">
            <select
              id="pdf-image-format"
              className="select"
              value={format}
              disabled={busy}
              onChange={(event) => {
                setFormat(event.target.value === 'jpeg' ? 'jpeg' : 'png');
                setResult(null);
              }}
            >
              <option value="png">PNG</option>
              <option value="jpeg">JPEG</option>
            </select>
          </ControlRow>

          <ControlRow label="Resolution" htmlFor="pdf-image-dpi" value={`${dpi} DPI`} hint="300 DPI is print size; 96 DPI is screen size.">
            <input
              id="pdf-image-dpi"
              type="range"
              min={72}
              max={300}
              step={6}
              value={dpi}
              disabled={busy}
              onChange={(event) => setDpi(Number(event.target.value))}
            />
          </ControlRow>

          <ControlRow label="Pages" htmlFor="pdf-image-from" hint="Inclusive. One image per page.">
            <div className="control-pair">
              <input
                id="pdf-image-from"
                className="input input-number"
                type="number"
                inputMode="numeric"
                min={1}
                max={ready?.pageCount ?? 999}
                aria-label="First page"
                value={from}
                disabled={!ready || busy}
                onChange={(event) => setFrom(event.target.value)}
              />
              <span aria-hidden="true">to</span>
              <input
                id="pdf-image-to"
                className="input input-number"
                type="number"
                inputMode="numeric"
                min={1}
                max={ready?.pageCount ?? 999}
                aria-label="Last page"
                value={to}
                disabled={!ready || busy}
                onChange={(event) => setTo(event.target.value)}
              />
            </div>
          </ControlRow>

          <button type="button" className="btn btn-primary" disabled={!ready || busy} onClick={() => void render()}>
            {busy ? 'Rendering…' : 'Render pages'}
          </button>
          <DownloadButton
            blob={download}
            filename={downloadName}
            label={result?.zip ? 'Download ZIP' : 'Download image'}
            mime={result?.zip ? 'application/zip' : format === 'png' ? 'image/png' : 'image/jpeg'}
            disabled={busy || download === null}
            variant="secondary"
          />
          {error ? <ErrorNote title="The pages were not rendered" message={error} /> : null}
          {progress ? (
            <p className="note" role="status">
              {progress}
            </p>
          ) : null}
          <p className="note">
            pdf.js renders the page in the tab at the DPI you choose. The PDF itself is never changed.
          </p>
        </>
      }
    >
      {!ready ? (
        <PdfDropZone onFiles={(files) => void load(files)} disabled={state.kind === 'loading'} />
      ) : (
        <>
          <div className="totals">
            <span>{ready.file.name}</span>
            <span>
              Pages <span className="mono">{ready.pageCount}</span>
            </span>
            <span>
              Source <span className="mono">{formatBytes(ready.bytes.length)}</span>
            </span>
          </div>
          <button type="button" className="btn btn-secondary" onClick={reset} disabled={busy}>
            Choose another PDF
          </button>
        </>
      )}

      {state.kind === 'error' ? <ErrorNote title={state.title} message={state.message} /> : null}

      {previewUrl && result ? (
        <div className="preview-well">
          <img className="preview-canvas" src={previewUrl} alt={`Rendered preview of ${single?.name ?? 'the first page'}`} />
        </div>
      ) : null}

      {result ? (
        <>
          <p className="note" role="status">
            {result.files.length} {result.files.length === 1 ? 'image' : 'images'} ·{' '}
            {result.files[0] ? `${result.files[0].width} × ${result.files[0].height}` : ''}
            {result.zip ? ` · ZIP ${formatBytes(result.zip.length)}` : ''}
          </p>
          <ul className="meta-list">
            {result.files.map((file) => (
              <li className="meta-row" key={file.name}>
                <dt>{file.name}</dt>
                <dd>
                  {file.width} × {file.height} · {formatBytes(file.bytes.length)}
                </dd>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </Workbench>
  );
}

export default PdfToImageTool;
