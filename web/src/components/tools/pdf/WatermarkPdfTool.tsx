import { useEffect, useState } from 'react';
import { ControlRow } from '../../ControlRow';
import { DownloadButton } from '../../DownloadButton';
import { ErrorNote } from '../../ErrorNote';
import { Workbench } from '../../Workbench';
import { deriveFilename } from '../../../lib/filename';
import { loadPdfLib } from '../../../lib/pdf/load';
import { parseRanges } from '../../../lib/pdf/ranges';
import { explainPdfError } from '../../../lib/pdf/validate';
import { PdfDropZone } from './PdfParts';
import { usePdfSource } from './usePdfSource';

type PositionKey =
  | 'center'
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

type PageChoice = 'all' | 'first' | 'last' | 'custom';

const POSITIONS: Record<PositionKey, { x: number; y: number; align: 'left' | 'center' | 'right' }> = {
  center: { x: 0.5, y: 0.5, align: 'center' },
  'top-left': { x: 0.06, y: 0.9, align: 'left' },
  'top-center': { x: 0.5, y: 0.9, align: 'center' },
  'top-right': { x: 0.94, y: 0.9, align: 'right' },
  'middle-left': { x: 0.06, y: 0.5, align: 'left' },
  'middle-right': { x: 0.94, y: 0.5, align: 'right' },
  'bottom-left': { x: 0.06, y: 0.1, align: 'left' },
  'bottom-center': { x: 0.5, y: 0.1, align: 'center' },
  'bottom-right': { x: 0.94, y: 0.1, align: 'right' },
};

function isPosition(value: string): value is PositionKey {
  return value in POSITIONS;
}

function isPageChoice(value: string): value is PageChoice {
  return value === 'all' || value === 'first' || value === 'last' || value === 'custom';
}

export function WatermarkPdfTool() {
  const { state, load, reset } = usePdfSource();
  const [text, setText] = useState('CONFIDENTIAL');
  const [opacity, setOpacity] = useState(18);
  const [rotation, setRotation] = useState(-30);
  const [position, setPosition] = useState<PositionKey>('center');
  const [pageChoice, setPageChoice] = useState<PageChoice>('all');
  const [customPages, setCustomPages] = useState('');
  const [result, setResult] = useState<{ bytes: Uint8Array; filename: string; pages: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ready = state.kind === 'ready' ? state : null;

  useEffect(() => {
    if (ready) setCustomPages(`1-${ready.pageCount}`);
  }, [ready]);

  const apply = async () => {
    if (!ready || busy) return;
    setError(null);
    setResult(null);

    const value = text.trim();
    if (value.length === 0) {
      setError('Type the watermark text first.');
      return;
    }
    if (value.length > 80) {
      setError('Keep the watermark text to 80 characters or fewer.');
      return;
    }

    let pages: number[];
    if (pageChoice === 'all') pages = Array.from({ length: ready.pageCount }, (_, index) => index + 1);
    else if (pageChoice === 'first') pages = [1];
    else if (pageChoice === 'last') pages = [ready.pageCount];
    else {
      const parsed = parseRanges(customPages, ready.pageCount);
      if (!parsed.ok) {
        setError(parsed.message);
        return;
      }
      pages = [...new Set(parsed.groups.flat())];
    }

    setBusy(true);
    try {
      const { PDFDocument, StandardFonts, degrees, rgb } = await loadPdfLib();
      const document = await PDFDocument.load(ready.bytes, { updateMetadata: false });
      const font = await document.embedFont(StandardFonts.HelveticaBold);
      const anchor = POSITIONS[position];

      for (const pageNumber of pages) {
        const page = document.getPage(pageNumber - 1);
        const { width, height } = page.getSize();
        const size = Math.max(12, Math.min(width, height) * 0.075);
        const textWidth = font.widthOfTextAtSize(value, size);
        let x = width * anchor.x;
        if (anchor.align === 'center') x -= textWidth / 2;
        if (anchor.align === 'right') x -= textWidth;
        const y = height * anchor.y;

        page.drawText(value, {
          x,
          y,
          size,
          font,
          color: rgb(0.36, 0.12, 0.06),
          opacity: Math.min(1, Math.max(0.05, opacity / 100)),
          rotate: degrees(rotation),
        });
      }

      const bytes = await document.save({ useObjectStreams: true });
      setResult({
        bytes,
        filename: deriveFilename(ready.file.name, { suffix: 'watermarked', extension: 'pdf' }),
        pages: pages.length,
      });
    } catch (cause) {
      setError(explainPdfError(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Workbench
      stageLabel="PDF watermark"
      controls={
        <>
          <ControlRow label="Watermark text" htmlFor="watermark-text" hint="Up to 80 characters, drawn in Helvetica Bold.">
            <input
              id="watermark-text"
              className="input"
              type="text"
              maxLength={80}
              value={text}
              disabled={busy}
              onChange={(event) => setText(event.target.value)}
            />
          </ControlRow>

          <ControlRow label="Opacity" htmlFor="watermark-opacity" value={`${opacity}%`}>
            <input
              id="watermark-opacity"
              type="range"
              min={5}
              max={100}
              step={1}
              value={opacity}
              disabled={busy}
              onChange={(event) => setOpacity(Number(event.target.value))}
            />
          </ControlRow>

          <ControlRow label="Rotation" htmlFor="watermark-rotation" value={`${rotation}°`}>
            <input
              id="watermark-rotation"
              type="range"
              min={-90}
              max={90}
              step={5}
              value={rotation}
              disabled={busy}
              onChange={(event) => setRotation(Number(event.target.value))}
            />
          </ControlRow>

          <ControlRow label="Position" htmlFor="watermark-position">
            <select
              id="watermark-position"
              className="select"
              value={position}
              disabled={busy}
              onChange={(event) => {
                if (isPosition(event.target.value)) setPosition(event.target.value);
              }}
            >
              <option value="center">Centre</option>
              <option value="top-left">Top left</option>
              <option value="top-center">Top centre</option>
              <option value="top-right">Top right</option>
              <option value="middle-left">Middle left</option>
              <option value="middle-right">Middle right</option>
              <option value="bottom-left">Bottom left</option>
              <option value="bottom-center">Bottom centre</option>
              <option value="bottom-right">Bottom right</option>
            </select>
          </ControlRow>

          <ControlRow label="Pages" htmlFor="watermark-pages">
            <select
              id="watermark-pages"
              className="select"
              value={pageChoice}
              disabled={busy}
              onChange={(event) => {
                if (isPageChoice(event.target.value)) setPageChoice(event.target.value);
              }}
            >
              <option value="all">Every page</option>
              <option value="first">First page</option>
              <option value="last">Last page</option>
              <option value="custom">Custom range</option>
            </select>
          </ControlRow>

          {pageChoice === 'custom' ? (
            <ControlRow label="Custom range" htmlFor="watermark-range" hint="For example 1-3, 7.">
              <input
                id="watermark-range"
                className="input"
                type="text"
                inputMode="numeric"
                value={customPages}
                disabled={busy}
                onChange={(event) => setCustomPages(event.target.value)}
              />
            </ControlRow>
          ) : null}

          <button type="button" className="btn btn-primary" disabled={!ready || busy} onClick={() => void apply()}>
            {busy ? 'Stamping…' : 'Add watermark'}
          </button>
          <DownloadButton
            blob={result?.bytes ?? null}
            filename={result?.filename ?? 'watermarked.pdf'}
            label="Download PDF"
            mime="application/pdf"
            disabled={busy}
            variant="secondary"
          />
          {error ? <ErrorNote title="The watermark was not added" message={error} /> : null}
          <p className="note">
            The text is drawn into a new copy as page content, so it prints with the page. The source PDF is not
            changed.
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
          </div>
          <button type="button" className="btn btn-secondary" onClick={reset} disabled={busy}>
            Choose another PDF
          </button>
        </>
      )}

      {state.kind === 'error' ? <ErrorNote title={state.title} message={state.message} /> : null}

      {result ? (
        <p className="note" role="status">
          Watermarked {result.pages} {result.pages === 1 ? 'page' : 'pages'} into {result.filename}.
        </p>
      ) : null}
    </Workbench>
  );
}

export default WatermarkPdfTool;
