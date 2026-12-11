import { useEffect, useState } from 'react';
import { DownloadButton } from '../../DownloadButton';
import { ErrorNote } from '../../ErrorNote';
import { Workbench } from '../../Workbench';
import { formatBytes } from '../../../lib/bytes';
import { deriveFilename } from '../../../lib/filename';
import { loadPdfLib } from '../../../lib/pdf/load';
import { openPdfJsDocument } from '../../../lib/pdf/load';
import { renderPageToCanvas } from '../../../lib/pdf/render';
import { explainPdfError } from '../../../lib/pdf/validate';
import { PdfDropZone } from './PdfParts';
import { usePdfSource } from './usePdfSource';

type PageEntry = { page: number; rotation: number };

const THUMB_WIDTH = 132;

export function OrganisePdfTool() {
  const { state, load, reset } = usePdfSource();
  const [pages, setPages] = useState<PageEntry[]>([]);
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const [thumbStatus, setThumbStatus] = useState('');
  const [result, setResult] = useState<{ bytes: Uint8Array; filename: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ready = state.kind === 'ready' ? state : null;

  useEffect(() => {
    setResult(null);
    setError(null);
    setThumbs({});
    setThumbStatus('');
    if (!ready) {
      setPages([]);
      return;
    }

    setPages(Array.from({ length: ready.pageCount }, (_, index) => ({ page: index + 1, rotation: 0 })));
    let cancelled = false;

    const run = async () => {
      try {
        const document = await openPdfJsDocument(ready.bytes);
        for (let index = 0; index < ready.pageCount; index += 1) {
          if (cancelled) break;
          setThumbStatus(`Rendering page ${index + 1} of ${ready.pageCount}…`);
          const page = await document.getPage(index + 1);
          const base = page.getViewport({ scale: 1 });
          const canvas = await renderPageToCanvas(document, index + 1, THUMB_WIDTH / base.width);
          const url = canvas.toDataURL('image/webp', 0.72);
          if (!cancelled) setThumbs((current) => ({ ...current, [index + 1]: url }));
        }
        await document.destroy();
        if (!cancelled) setThumbStatus('');
      } catch {
        if (!cancelled) setThumbStatus('Thumbnails are unavailable; the page list still works.');
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [ready]);

  const rotate = (index: number, delta: number) => {
    setPages((current) =>
      current.map((entry, position) =>
        position === index ? { ...entry, rotation: (entry.rotation + delta + 360) % 360 } : entry,
      ),
    );
    setResult(null);
  };

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    setPages((current) => {
      const next = [...current];
      const [moved] = next.splice(index, 1);
      if (moved) next.splice(target, 0, moved);
      return next;
    });
    setResult(null);
  };

  const remove = (index: number) => {
    setPages((current) => current.filter((_, position) => position !== index));
    setResult(null);
  };

  const apply = async () => {
    if (!ready || busy || pages.length === 0) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const { PDFDocument, degrees } = await loadPdfLib();
      const source = await PDFDocument.load(ready.bytes, { updateMetadata: false });
      const output = await PDFDocument.create();
      for (const entry of pages) {
        const copied = await output.copyPages(source, [entry.page - 1]);
        const page = copied[0];
        if (!page) continue;
        const existing = page.getRotation().angle;
        page.setRotation(degrees((existing + entry.rotation) % 360));
        output.addPage(page);
      }
      const bytes = await output.save({ useObjectStreams: true });
      setResult({ bytes, filename: deriveFilename(ready.file.name, { suffix: 'organised', extension: 'pdf' }) });
    } catch (cause) {
      setError(explainPdfError(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Workbench
      stageLabel="PDF pages"
      controls={
        <>
          <p className="note">
            Page thumbnails are rendered here. Rotate, remove and reorder pages, then build a new PDF. The source is
            not modified.
          </p>
          <button type="button" className="btn btn-primary" disabled={!ready || busy || pages.length === 0} onClick={() => void apply()}>
            {busy ? 'Building…' : `Build PDF from ${pages.length} ${pages.length === 1 ? 'page' : 'pages'}`}
          </button>
          <DownloadButton
            blob={result?.bytes ?? null}
            filename={result?.filename ?? 'organised.pdf'}
            label="Download PDF"
            mime="application/pdf"
            disabled={busy}
            variant="secondary"
          />
          {error ? <ErrorNote title="The PDF was not built" message={error} /> : null}
          {thumbStatus ? (
            <p className="note" role="status">
              {thumbStatus}
            </p>
          ) : null}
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
              Overview <span className="mono">{pages.length} of {ready.pageCount} pages</span>
            </span>
            {result ? (
              <span>
                Output <span className="mono">{formatBytes(result.bytes.length)}</span>
              </span>
            ) : null}
          </div>
          <button type="button" className="btn btn-secondary" onClick={reset} disabled={busy}>
            Choose another PDF
          </button>

          <ol className="page-grid">
            {pages.map((entry, index) => (
              <li className="page-card" key={`${entry.page}-${index}`}>
                <div className="page-thumb">
                  {thumbs[entry.page] ? (
                    <img
                      src={thumbs[entry.page]}
                      alt={`Page ${entry.page} thumbnail`}
                      style={{ transform: `rotate(${entry.rotation}deg)` }}
                    />
                  ) : (
                    <span className="page-thumb-empty">Page {entry.page}</span>
                  )}
                </div>
                <div className="page-card-body">
                  <span className="batch-status">
                    Page {entry.page} · {entry.rotation}°
                  </span>
                  <div className="page-card-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-small"
                      aria-label={`Rotate page ${entry.page} anticlockwise`}
                      disabled={busy}
                      onClick={() => rotate(index, -90)}
                    >
                      ↺
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-small"
                      aria-label={`Rotate page ${entry.page} clockwise`}
                      disabled={busy}
                      onClick={() => rotate(index, 90)}
                    >
                      ↻
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-small"
                      aria-label={`Move page ${entry.page} earlier`}
                      disabled={busy || index === 0}
                      onClick={() => move(index, -1)}
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-small"
                      aria-label={`Move page ${entry.page} later`}
                      disabled={busy || index === pages.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      →
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-small"
                      aria-label={`Delete page ${entry.page}`}
                      disabled={busy || pages.length === 1}
                      onClick={() => remove(index)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}

      {state.kind === 'error' ? <ErrorNote title={state.title} message={state.message} /> : null}
    </Workbench>
  );
}

export default OrganisePdfTool;
