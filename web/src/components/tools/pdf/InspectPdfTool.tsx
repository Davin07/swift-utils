import { useEffect, useState } from 'react';
import { DownloadButton } from '../../DownloadButton';
import { ErrorNote } from '../../ErrorNote';
import { Workbench } from '../../Workbench';
import { formatBytes } from '../../../lib/bytes';
import { deriveFilename } from '../../../lib/filename';
import { loadPdfLib } from '../../../lib/pdf/load';
import { explainPdfError } from '../../../lib/pdf/validate';
import { PdfDropZone, PdfFactRow } from './PdfParts';
import { usePdfSource } from './usePdfSource';

type Metadata = {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  created: string;
  modified: string;
  pages: string;
  version: string;
};

const FIELDS: { key: keyof Metadata; label: string }[] = [
  { key: 'title', label: 'Title' },
  { key: 'author', label: 'Author' },
  { key: 'subject', label: 'Subject' },
  { key: 'keywords', label: 'Keywords' },
  { key: 'creator', label: 'Creator' },
  { key: 'producer', label: 'Producer' },
  { key: 'created', label: 'Created' },
  { key: 'modified', label: 'Modified' },
  { key: 'pages', label: 'Pages' },
  { key: 'version', label: 'PDF version' },
];

function dateLabel(value: Date | undefined): string {
  return value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString().slice(0, 10) : 'Not set';
}

function textLabel(value: string | undefined): string {
  return value && value.trim().length > 0 ? value : 'Not set';
}

export function InspectPdfTool() {
  const { state, load, reset } = usePdfSource();
  const [metadata, setMetadata] = useState<Metadata | null>(null);
  const [result, setResult] = useState<{ bytes: Uint8Array; filename: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ready = state.kind === 'ready' ? state : null;

  useEffect(() => {
    setResult(null);
    setError(null);
    setMetadata(null);
    if (!ready) return;
    let cancelled = false;

    const run = async () => {
      try {
        const { PDFDocument } = await loadPdfLib();
        const document = await PDFDocument.load(ready.bytes, { updateMetadata: false });
        if (cancelled) return;
        const signature = /^%PDF-(\d+\.\d+)/.exec(new TextDecoder().decode(ready.bytes.slice(0, 16)));
        setMetadata({
          title: textLabel(document.getTitle()),
          author: textLabel(document.getAuthor()),
          subject: textLabel(document.getSubject()),
          keywords: textLabel(document.getKeywords()),
          creator: textLabel(document.getCreator()),
          producer: textLabel(document.getProducer()),
          created: dateLabel(document.getCreationDate()),
          modified: dateLabel(document.getModificationDate()),
          pages: String(document.getPageCount()),
          version: signature?.[1] ?? 'Unknown',
        });
      } catch (cause) {
        if (!cancelled) setError(explainPdfError(cause));
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [ready]);

  const strip = async () => {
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
      setResult({ bytes, filename: deriveFilename(ready.file.name, { suffix: 'clean', extension: 'pdf' }) });
    } catch (cause) {
      setError(explainPdfError(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Workbench
      stageLabel="PDF metadata"
      controls={
        <>
          <button type="button" className="btn btn-primary" disabled={!ready || busy} onClick={() => void strip()}>
            {busy ? 'Stripping…' : 'Strip metadata'}
          </button>
          <DownloadButton
            blob={result?.bytes ?? null}
            filename={result?.filename ?? 'clean.pdf'}
            label="Download clean PDF"
            mime="application/pdf"
            disabled={busy}
            variant="secondary"
          />
          {error ? <ErrorNote title="The metadata could not be read" message={error} /> : null}
          <p className="note">
            The clean copy is a new document. It carries none of the original title, author, subject, keywords, creator
            or dates, and it drops the XMP block.
          </p>
          <p className="note">
            pdf-lib records itself as the Producer when it writes a file, so the clean copy says pdf-lib rather than
            the original application. That is a library fact, not a hidden trace.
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
              Size <span className="mono">{formatBytes(ready.bytes.length)}</span>
            </span>
            <span>
              Pages <span className="mono">{ready.pageCount}</span>
            </span>
          </div>
          <button type="button" className="btn btn-secondary" onClick={reset} disabled={busy}>
            Choose another PDF
          </button>

          <dl className="meta-list">
            {metadata ? (
              FIELDS.map((field) => (
                <PdfFactRow
                  key={field.key}
                  label={field.label}
                  value={metadata[field.key]}
                  mono={field.key !== 'title' && field.key !== 'author' && field.key !== 'subject' && field.key !== 'keywords'}
                />
              ))
            ) : (
              <div className="meta-row">
                <dt>Reading</dt>
                <dd>Reading the document information dictionary…</dd>
              </div>
            )}
          </dl>
        </>
      )}

      {state.kind === 'error' ? <ErrorNote title={state.title} message={state.message} /> : null}

      {result ? (
        <p className="note" role="status">
          Clean copy written: {formatBytes(result.bytes.length)}. Download it above.
        </p>
      ) : null}
    </Workbench>
  );
}

export default InspectPdfTool;
