import { useRef, useState } from 'react';
import { DownloadButton } from '../../DownloadButton';
import { ErrorNote } from '../../ErrorNote';
import { Workbench } from '../../Workbench';
import { formatBytes } from '../../../lib/bytes';
import { deriveFilename } from '../../../lib/filename';
import { loadPdfLib } from '../../../lib/pdf/load';
import { pageCountLabel } from '../../../lib/pdf/ranges';
import {
  MAX_PDF_FILES,
  MAX_PDF_TOTAL_BYTES,
  explainPdfError,
  validatePdfFile,
} from '../../../lib/pdf/validate';
import { PdfDropZone } from './PdfParts';

type MergeEntry = { id: string; file: File; bytes: Uint8Array; pageCount: number };
type MergeResult = { bytes: Uint8Array; filename: string; pageCount: number; files: number };

export function MergePdfTool() {
  const [entries, setEntries] = useState<MergeEntry[]>([]);
  const [result, setResult] = useState<MergeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const idRef = useRef(0);

  const addFiles = async (files: File[]) => {
    setError(null);
    setResult(null);
    const additions: MergeEntry[] = [];
    const problems: string[] = [];
    let total = entries.reduce((sum, entry) => sum + entry.file.size, 0);
    let count = entries.length;

    setBusy(true);
    try {
      const { PDFDocument } = await loadPdfLib();
      for (const file of files) {
        if (count >= MAX_PDF_FILES) {
          problems.push(`${file.name}: the merge is limited to ${MAX_PDF_FILES} PDFs.`);
          continue;
        }
        if (total + file.size > MAX_PDF_TOTAL_BYTES) {
          problems.push(`${file.name}: the merge total is limited to ${formatBytes(MAX_PDF_TOTAL_BYTES)}.`);
          continue;
        }

        const bytes = new Uint8Array(await file.arrayBuffer());
        const verdict = validatePdfFile(file, bytes);
        if (!verdict.ok) {
          problems.push(`${file.name}: ${verdict.message}`);
          continue;
        }

        try {
          const document = await PDFDocument.load(bytes, { updateMetadata: false });
          additions.push({ id: `f${(idRef.current += 1)}`, file, bytes, pageCount: document.getPageCount() });
          total += file.size;
          count += 1;
        } catch (cause) {
          problems.push(`${file.name}: ${explainPdfError(cause)}`);
        }
      }
    } finally {
      setBusy(false);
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

  const merge = async () => {
    if (busy || entries.length < 2) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const { PDFDocument } = await loadPdfLib();
      const output = await PDFDocument.create();
      for (const entry of entries) {
        const source = await PDFDocument.load(entry.bytes, { updateMetadata: false });
        const pages = await output.copyPages(source, source.getPageIndices());
        for (const page of pages) output.addPage(page);
      }
      const bytes = await output.save({ useObjectStreams: true });
      setResult({
        bytes,
        filename: deriveFilename(entries[0]!.file.name, { suffix: 'merged', extension: 'pdf' }),
        pageCount: output.getPageCount(),
        files: entries.length,
      });
    } catch (cause) {
      setError(explainPdfError(cause));
    } finally {
      setBusy(false);
    }
  };

  const pageTotal = entries.reduce((sum, entry) => sum + entry.pageCount, 0);

  return (
    <Workbench
      stageLabel="PDF merge"
      controls={
        <>
          <p className="note">
            Drop two or more PDFs. Every page is copied, in this order, into a new document. Bookmarks and form
            fields from the sources are not carried over.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || entries.length < 2}
            onClick={() => void merge()}
          >
            {busy ? 'Merging…' : `Merge ${entries.length} ${entries.length === 1 ? 'PDF' : 'PDFs'}`}
          </button>
          <DownloadButton
            blob={result?.bytes ?? null}
            filename={result?.filename ?? 'merged.pdf'}
            label="Download PDF"
            mime="application/pdf"
            disabled={busy}
            variant="secondary"
          />
          {error ? <ErrorNote title="Some files were not added" message={error} /> : null}
        </>
      }
    >
      <PdfDropZone
        multiple
        disabled={busy}
        label="Drop PDFs or choose files"
        hint={`Two or more PDFs, up to ${MAX_PDF_FILES} files and ${formatBytes(MAX_PDF_TOTAL_BYTES)} in total.`}
        onFiles={(files) => void addFiles(files)}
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
                  <p className="batch-bytes">
                    {formatBytes(entry.file.size)} · {pageCountLabel(entry.pageCount)}
                  </p>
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
            <span>
              {entries.length} {entries.length === 1 ? 'PDF' : 'PDFs'} in
            </span>
            <span>
              Pages in <span className="mono">{pageTotal}</span>
            </span>
            <span>
              Output{' '}
              <span className="mono">{result ? `${pageCountLabel(result.pageCount)} · ${formatBytes(result.bytes.length)}` : '—'}</span>
            </span>
          </div>
        </>
      ) : (
        <p className="note">The order list appears here after you add PDFs.</p>
      )}

      {result ? (
        <p className="note" role="status">
          Merged {result.files} PDFs into {result.filename} ({pageCountLabel(result.pageCount)}).
        </p>
      ) : null}
    </Workbench>
  );
}

export default MergePdfTool;
