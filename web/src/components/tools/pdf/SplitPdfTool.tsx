import { useEffect, useState } from 'react';
import { ControlRow } from '../../ControlRow';
import { DownloadButton } from '../../DownloadButton';
import { ErrorNote } from '../../ErrorNote';
import { Workbench } from '../../Workbench';
import { formatBytes } from '../../../lib/bytes';
import { stemOf, uniqueName } from '../../../lib/filename';
import { loadPdfLib } from '../../../lib/pdf/load';
import {
  chunkPages,
  describePages,
  pageCountLabel,
  parseRanges,
  selectedPages,
} from '../../../lib/pdf/ranges';
import { explainPdfError } from '../../../lib/pdf/validate';
import { buildZip, type ZipEntry } from '../../../lib/zip';
import { PdfDropZone } from './PdfParts';
import { usePdfSource } from './usePdfSource';

type SplitMode = 'ranges' | 'every' | 'selected';
type SplitResult = { files: ZipEntry[]; zip: Uint8Array | null; pages: number };

export function SplitPdfTool() {
  const { state, load, reset } = usePdfSource();
  const [mode, setMode] = useState<SplitMode>('ranges');
  const [ranges, setRanges] = useState('');
  const [every, setEvery] = useState('2');
  const [selected, setSelected] = useState('');
  const [result, setResult] = useState<SplitResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ready = state.kind === 'ready' ? state : null;

  useEffect(() => {
    setResult(null);
    setError(null);
    setRanges((current) => (ready && current.trim().length === 0 ? `1-${ready.pageCount}` : ready ? current : ''));
    setEvery('2');
    setSelected((current) => (ready && current.trim().length === 0 ? '1' : ready ? current : ''));
  }, [ready]);

  const build = async (groups: number[][], baseName: string): Promise<void> => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    setResult(null);
    const taken = new Set<string>();
    try {
      const { PDFDocument } = await loadPdfLib();
      const source = await PDFDocument.load(ready.bytes, { updateMetadata: false });
      const files: ZipEntry[] = [];

      for (const group of groups) {
        const output = await PDFDocument.create();
        const pages = await output.copyPages(source, group.map((page) => page - 1));
        for (const page of pages) output.addPage(page);
        const bytes = await output.save({ useObjectStreams: true });
        const label = groups.length === 1 ? '' : `-pages-${describePages(group)}`;
        const name = uniqueName(`${baseName}${label}.pdf`, taken);
        files.push({ name, data: bytes });
      }

      if (files.length === 0) {
        setError('No output was produced. Check the page range.');
        return;
      }

      const zip = files.length > 1 ? await buildZip(files) : null;
      setResult({ files, zip, pages: groups.reduce((sum, group) => sum + group.length, 0) });
    } catch (cause) {
      setError(explainPdfError(cause));
    } finally {
      setBusy(false);
    }
  };

  const split = () => {
    if (!ready) return;
    setError(null);
    const baseName = stemOf(ready.file.name);

    if (mode === 'ranges') {
      const parsed = parseRanges(ranges, ready.pageCount);
      if (!parsed.ok) {
        setError(parsed.message);
        return;
      }
      void build(parsed.groups, baseName);
      return;
    }

    if (mode === 'every') {
      const size = Number.parseInt(every, 10);
      if (!Number.isFinite(size) || size < 1) {
        setError('Pages per file must be a whole number of 1 or more.');
        return;
      }
      const chunks = chunkPages(ready.pageCount, size);
      if (chunks.length === 0) {
        setError('No pages to split.');
        return;
      }
      void build(chunks, baseName);
      return;
    }

    const picked = selectedPages(selected, ready.pageCount);
    if ('message' in picked) {
      setError(picked.message);
      return;
    }
    void build([picked.pages], baseName);
  };

  const single = result && result.files.length === 1 ? result.files[0] : null;
  const download = result ? (result.zip ?? single?.data ?? null) : null;
  const downloadName = result
    ? result.zip
      ? `${stemOf(ready?.file.name ?? 'document')}-split.zip`
      : (single?.name ?? 'split.pdf')
    : 'split.pdf';

  return (
    <Workbench
      stageLabel="PDF split"
      controls={
        <>
          <ControlRow label="How to split" hint="Each route writes new PDFs; the source file is untouched.">
            <div className="segmented" role="group" aria-label="Split mode">
              <button type="button" aria-pressed={mode === 'ranges'} onClick={() => setMode('ranges')}>
                Ranges
              </button>
              <button type="button" aria-pressed={mode === 'every'} onClick={() => setMode('every')}>
                Every N
              </button>
              <button type="button" aria-pressed={mode === 'selected'} onClick={() => setMode('selected')}>
                Selected
              </button>
            </div>
          </ControlRow>

          {mode === 'ranges' ? (
            <ControlRow
              label="Page ranges"
              htmlFor="split-ranges"
              hint="Comma-separated. Each range becomes its own PDF, such as 1-3, 4-6."
            >
              <input
                id="split-ranges"
                className="input"
                type="text"
                inputMode="numeric"
                placeholder="1-3, 4-6"
                value={ranges}
                disabled={!ready || busy}
                onChange={(event) => setRanges(event.target.value)}
              />
            </ControlRow>
          ) : null}

          {mode === 'every' ? (
            <ControlRow label="Pages per file" htmlFor="split-every" hint="The last file keeps the remaining pages.">
              <input
                id="split-every"
                className="input input-number"
                type="number"
                inputMode="numeric"
                min={1}
                max={ready?.pageCount ?? 999}
                value={every}
                disabled={!ready || busy}
                onChange={(event) => setEvery(event.target.value)}
              />
            </ControlRow>
          ) : null}

          {mode === 'selected' ? (
            <ControlRow
              label="Selected pages"
              htmlFor="split-selected"
              hint="One PDF holding just these pages, in this order. Repeats are dropped."
            >
              <input
                id="split-selected"
                className="input"
                type="text"
                inputMode="numeric"
                placeholder="1, 4, 7-9"
                value={selected}
                disabled={!ready || busy}
                onChange={(event) => setSelected(event.target.value)}
              />
            </ControlRow>
          ) : null}

          <button type="button" className="btn btn-primary" disabled={!ready || busy} onClick={split}>
            {busy ? 'Splitting…' : 'Split PDF'}
          </button>
          <DownloadButton
            blob={download}
            filename={downloadName}
            label={result?.zip ? 'Download ZIP' : 'Download PDF'}
            mime={result?.zip ? 'application/zip' : 'application/pdf'}
            disabled={busy || download === null}
            variant="secondary"
          />
          {error ? <ErrorNote title="The split did not run" message={error} /> : null}
          <p className="note">
            Pages are copied into fresh documents. Annotations, bookmarks and form data attached to a page may not
            survive the copy.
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

      {state.kind === 'loading' ? (
        <p className="note" role="status">
          Reading the PDF…
        </p>
      ) : null}
      {state.kind === 'error' ? <ErrorNote title={state.title} message={state.message} /> : null}

      {result ? (
        <div>
          <p className="note" role="status">
            {pageCountLabel(result.pages)} across {result.files.length} {result.files.length === 1 ? 'file' : 'files'}
            {result.zip ? `, zipped as ${formatBytes(result.zip.length)}` : ''}.
          </p>
          <ul className="meta-list" style={{ marginTop: 'var(--space-sm)' }}>
            {result.files.map((file) => (
              <li className="meta-row" key={file.name}>
                <dt>{file.name}</dt>
                <dd>{formatBytes(file.data.length)}</dd>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Workbench>
  );
}

export default SplitPdfTool;
