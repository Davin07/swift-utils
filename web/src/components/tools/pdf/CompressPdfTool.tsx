import { useState } from 'react';
import { DownloadButton } from '../../DownloadButton';
import { ErrorNote } from '../../ErrorNote';
import { Workbench } from '../../Workbench';
import { formatBytes, formatDelta } from '../../../lib/bytes';
import { deriveFilename } from '../../../lib/filename';
import { loadPdfLib } from '../../../lib/pdf/load';
import { explainPdfError } from '../../../lib/pdf/validate';
import { PdfDropZone } from './PdfParts';
import { usePdfSource } from './usePdfSource';

type CompressResult = { bytes: Uint8Array; filename: string; smaller: boolean };

export function CompressPdfTool() {
  const { state, load, reset } = usePdfSource();
  const [result, setResult] = useState<CompressResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ready = state.kind === 'ready' ? state : null;

  const compress = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const { PDFDocument } = await loadPdfLib();
      const source = await PDFDocument.load(ready.bytes, { updateMetadata: false });
      const output = await PDFDocument.create();
      const pages = await output.copyPages(source, source.getPageIndices());
      for (const page of pages) output.addPage(page);
      const bytes = await output.save({ useObjectStreams: true });
      setResult({
        bytes,
        filename: deriveFilename(ready.file.name, { suffix: 'compressed', extension: 'pdf' }),
        smaller: bytes.length < ready.bytes.length,
      });
    } catch (cause) {
      setError(explainPdfError(cause));
    } finally {
      setBusy(false);
    }
  };

  const delta = result && ready ? formatDelta(ready.bytes.length, result.bytes.length) : null;

  return (
    <Workbench
      stageLabel="PDF compression"
      controls={
        <>
          <button type="button" className="btn btn-primary" disabled={!ready || busy} onClick={() => void compress()}>
            {busy ? 'Compressing…' : 'Compress PDF'}
          </button>
          <DownloadButton
            blob={result?.bytes ?? null}
            filename={result?.filename ?? 'compressed.pdf'}
            label="Download PDF"
            mime="application/pdf"
            disabled={busy}
            variant="secondary"
          />
          {error ? <ErrorNote title="The compression failed" message={error} /> : null}
          <p className="note">
            The new file is re-serialised with object streams, and pages and objects that nothing references are
            dropped. Embedded photos and fonts are copied as they are.
          </p>
          <p className="note">
            That is the honest limit: a PDF that is already optimised can come out the same size or slightly larger.
            Re-encoding scanned pages needs a rasteriser, which this tool does not pretend to be.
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
              Source <span className="mono">{formatBytes(ready.bytes.length)}</span>
            </span>
            <span>
              Pages <span className="mono">{ready.pageCount}</span>
            </span>
          </div>
          <button type="button" className="btn btn-secondary" onClick={reset} disabled={busy}>
            Choose another PDF
          </button>
        </>
      )}

      {state.kind === 'error' ? <ErrorNote title={state.title} message={state.message} /> : null}

      {result && ready ? (
        <>
          <div className="receipt">
            <div className="receipt-cell">
              <div className="receipt-label">File</div>
              <div className="receipt-name">{result.filename}</div>
            </div>
            <div className="receipt-cell">
              <div className="receipt-label">Source</div>
              <div className="receipt-value">{formatBytes(ready.bytes.length)}</div>
            </div>
            <div className="receipt-cell">
              <div className="receipt-label">Result</div>
              <div className="receipt-value">{formatBytes(result.bytes.length)}</div>
            </div>
            <div className="receipt-cell">
              <div className="receipt-label">Change</div>
              <div className="receipt-delta">{delta ? delta.text : 'same size'}</div>
            </div>
          </div>
          <p className="note" role="status">
            {result.smaller
              ? `Saved ${formatBytes(ready.bytes.length - result.bytes.length)}.`
              : 'This PDF is already optimised: the clean copy is not smaller than the source.'}
          </p>
        </>
      ) : null}
    </Workbench>
  );
}

export default CompressPdfTool;
