import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ControlRow } from '../../ControlRow';
import { DownloadButton } from '../../DownloadButton';
import { ErrorNote } from '../../ErrorNote';
import { Workbench } from '../../Workbench';
import { deriveFilename } from '../../../lib/filename';
import { loadPdfLib, openPdfJsDocument } from '../../../lib/pdf/load';
import { renderPageToCanvas } from '../../../lib/pdf/render';
import { explainPdfError } from '../../../lib/pdf/validate';
import { PdfDropZone } from './PdfParts';
import { usePdfSource } from './usePdfSource';

type SignatureMode = 'draw' | 'type';
type PositionKey =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

const POSITIONS: Record<PositionKey, { x: number; y: number }> = {
  'top-left': { x: 0.08, y: 0.92 },
  'top-center': { x: 0.5, y: 0.92 },
  'top-right': { x: 0.92, y: 0.92 },
  'middle-left': { x: 0.08, y: 0.5 },
  center: { x: 0.5, y: 0.5 },
  'middle-right': { x: 0.92, y: 0.5 },
  'bottom-left': { x: 0.08, y: 0.08 },
  'bottom-center': { x: 0.5, y: 0.08 },
  'bottom-right': { x: 0.92, y: 0.08 },
};

function isPosition(value: string): value is PositionKey {
  return value in POSITIONS;
}

function anchorX(position: PositionKey, width: number, textWidth: number): number {
  if (position.endsWith('left')) return width * POSITIONS[position].x;
  if (position.endsWith('right')) return width * POSITIONS[position].x - textWidth;
  return width * POSITIONS[position].x - textWidth / 2;
}

export function SignPdfTool() {
  const { state, load, reset } = usePdfSource();
  const [mode, setMode] = useState<SignatureMode>('draw');
  const [typed, setTyped] = useState('');
  const [hasInk, setHasInk] = useState(false);
  const [inkPreview, setInkPreview] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [position, setPosition] = useState<PositionKey>('bottom-right');
  const [size, setSize] = useState(26);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [result, setResult] = useState<{ bytes: Uint8Array; filename: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [drawing, setDrawing] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const ready = state.kind === 'ready' ? state : null;

  useEffect(() => {
    setResult(null);
    setPage(1);
    setPreviewUrl(null);
    if (!ready) return;
    let cancelled = false;

    const run = async () => {
      try {
        const document = await openPdfJsDocument(ready.bytes);
        const canvas = await renderPageToCanvas(document, 1, 0.7);
        if (!cancelled) setPreviewUrl(canvas.toDataURL('image/jpeg', 0.8));
        await document.destroy();
      } catch {
        if (!cancelled) setPreviewUrl(null);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [ready]);

  useEffect(() => {
    if (!ready || page === 1) return;
    let cancelled = false;
    const run = async () => {
      try {
        const document = await openPdfJsDocument(ready.bytes);
        const canvas = await renderPageToCanvas(document, page, 0.7);
        if (!cancelled) setPreviewUrl(canvas.toDataURL('image/jpeg', 0.8));
        await document.destroy();
      } catch {
        if (!cancelled) setPreviewUrl(null);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [ready, page]);

  const pointFor = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const bounds = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * canvas.width,
      y: ((event.clientY - bounds.top) / bounds.height) * canvas.height,
    };
  };

  const startStroke = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const point = pointFor(event);
    if (!canvas || !point) return;
    canvas.setPointerCapture(event.pointerId);
    setDrawing(true);
    lastPoint.current = point;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.fillStyle = '#171511';
    context.beginPath();
    context.arc(point.x, point.y, 1.6, 0, Math.PI * 2);
    context.fill();
    setHasInk(true);
  };

  const moveStroke = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const canvas = canvasRef.current;
    const point = pointFor(event);
    if (!canvas || !point || !lastPoint.current) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.strokeStyle = '#171511';
    context.lineWidth = 3.2;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    context.moveTo(lastPoint.current.x, lastPoint.current.y);
    context.lineTo(point.x, point.y);
    context.stroke();
    lastPoint.current = point;
    setHasInk(true);
  };

  const endStroke = () => {
    setDrawing(false);
    lastPoint.current = null;
    const canvas = canvasRef.current;
    if (canvas) setInkPreview(canvas.toDataURL('image/png'));
  };

  const clearPad = () => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
    setHasInk(false);
    setInkPreview(null);
  };

  const place = async () => {
    if (!ready || busy) return;
    setError(null);
    setResult(null);

    if (mode === 'draw' && !hasInk) {
      setError('Draw a signature on the pad first, or switch to a typed signature.');
      return;
    }
    if (mode === 'type' && typed.trim().length === 0) {
      setError('Type the name to sign with first.');
      return;
    }

    setBusy(true);
    try {
      const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
      const document = await PDFDocument.load(ready.bytes, { updateMetadata: false });
      const target = document.getPage(page - 1);
      const { width, height } = target.getSize();
      const anchor = POSITIONS[position];

      if (mode === 'draw') {
        const canvas = canvasRef.current;
        if (!canvas) throw new Error('The signature pad is not available.');
        const dataUrl = canvas.toDataURL('image/png');
        const binary = atob(dataUrl.split(',')[1] ?? '');
        const png = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index += 1) png[index] = binary.charCodeAt(index);
        const image = await document.embedPng(png);
        const drawWidth = width * (size / 100);
        const drawHeight = (drawWidth * image.height) / image.width;
        const x = anchorX(position, width, drawWidth);
        target.drawImage(image, { x, y: height * anchor.y - drawHeight / 2, width: drawWidth, height: drawHeight });
      } else {
        const font = await document.embedFont(StandardFonts.HelveticaOblique);
        const fontSize = Math.max(10, width * (size / 100) / 4);
        const text = typed.trim();
        target.drawText(text, {
          x: anchorX(position, width, font.widthOfTextAtSize(text, fontSize)),
          y: height * anchor.y - font.heightAtSize(fontSize) / 2,
          size: fontSize,
          font,
          color: rgb(0.09, 0.08, 0.07),
        });
      }

      const bytes = await document.save({ useObjectStreams: true });
      setResult({ bytes, filename: deriveFilename(ready.file.name, { suffix: 'signed', extension: 'pdf' }) });
    } catch (cause) {
      setError(explainPdfError(cause));
    } finally {
      setBusy(false);
    }
  };

  const previewBox = ready ? (
    <div className="signature-preview">
      {previewUrl ? <img src={previewUrl} alt={`Preview of page ${page}`} /> : <span className="preview-empty">Rendering page…</span>}
      <div
        className="signature-preview-mark"
        style={{
          left: `${POSITIONS[position].x * 100}%`,
          top: `${(1 - POSITIONS[position].y) * 100}%`,
          width: `${size}%`,
          transform: `translate(${position.endsWith('left') ? '0' : position.endsWith('right') ? '-100%' : '-50%'}, -50%)`,
        }}
        aria-hidden="true"
      >
        {mode === 'draw' && inkPreview ? (
          <img src={inkPreview} alt="" />
        ) : mode === 'type' && typed.trim().length > 0 ? (
          <span className="signature-typed" style={{ fontSize: `${size * 0.32}cqw` }}>
            {typed.trim()}
          </span>
        ) : (
          <span className="signature-placeholder">Signature</span>
        )}
      </div>
    </div>
  ) : null;

  return (
    <Workbench
      stageLabel="PDF signature"
      controls={
        <>
          <ControlRow label="Signature" hint="Drawing needs a pointer; the typed route works with the keyboard alone.">
            <div className="segmented" role="group" aria-label="Signature mode">
              <button type="button" aria-pressed={mode === 'draw'} onClick={() => setMode('draw')}>
                Draw
              </button>
              <button type="button" aria-pressed={mode === 'type'} onClick={() => setMode('type')}>
                Type
              </button>
            </div>
          </ControlRow>

          {mode === 'draw' ? (
            <div className="control-group">
              <canvas
                ref={canvasRef}
                className="signature-pad"
                width={640}
                height={240}
                aria-label="Signature pad: draw with a pointer"
                onPointerDown={startStroke}
                onPointerMove={moveStroke}
                onPointerUp={endStroke}
                onPointerCancel={endStroke}
              />
              <button type="button" className="btn btn-secondary btn-small" onClick={clearPad}>
                Clear pad
              </button>
            </div>
          ) : (
            <ControlRow label="Name to sign" htmlFor="sign-name">
              <input
                id="sign-name"
                className="input"
                type="text"
                maxLength={60}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
              />
            </ControlRow>
          )}

          <ControlRow label="Page" htmlFor="sign-page">
            <select
              id="sign-page"
              className="select"
              value={page}
              disabled={!ready || busy}
              onChange={(event) => {
                setPage(Number(event.target.value));
                setResult(null);
              }}
            >
              {ready
                ? Array.from({ length: ready.pageCount }, (_, index) => (
                    <option key={index + 1} value={index + 1}>
                      {index + 1}
                    </option>
                  ))
                : null}
            </select>
          </ControlRow>

          <ControlRow label="Position" htmlFor="sign-position">
            <select
              id="sign-position"
              className="select"
              value={position}
              disabled={busy}
              onChange={(event) => {
                if (isPosition(event.target.value)) setPosition(event.target.value);
              }}
            >
              <option value="bottom-right">Bottom right</option>
              <option value="bottom-center">Bottom centre</option>
              <option value="bottom-left">Bottom left</option>
              <option value="middle-left">Middle left</option>
              <option value="center">Centre</option>
              <option value="middle-right">Middle right</option>
              <option value="top-left">Top left</option>
              <option value="top-center">Top centre</option>
              <option value="top-right">Top right</option>
            </select>
          </ControlRow>

          <ControlRow label="Size" htmlFor="sign-size" value={`${size}% of the page width`}>
            <input
              id="sign-size"
              type="range"
              min={10}
              max={50}
              step={1}
              value={size}
              disabled={busy}
              onChange={(event) => setSize(Number(event.target.value))}
            />
          </ControlRow>

          <button type="button" className="btn btn-primary" disabled={!ready || busy} onClick={() => void place()}>
            {busy ? 'Signing…' : 'Sign and flatten'}
          </button>
          <DownloadButton
            blob={result?.bytes ?? null}
            filename={result?.filename ?? 'signed.pdf'}
            label="Download PDF"
            mime="application/pdf"
            disabled={busy}
            variant="secondary"
          />
          {error ? <ErrorNote title="The signature was not placed" message={error} /> : null}
          <p className="note">
            This is a drawn signature flattened into a new PDF, not a cryptographic signature. It proves nothing about
            the signer on its own.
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
              Page <span className="mono">{page}</span>
            </span>
          </div>
          <button type="button" className="btn btn-secondary" onClick={reset} disabled={busy}>
            Choose another PDF
          </button>
          {previewBox}
          {result ? (
            <p className="note" role="status">
              Signed page {page} into {result.filename}.
            </p>
          ) : null}
        </>
      )}

      {state.kind === 'error' ? <ErrorNote title={state.title} message={state.message} /> : null}
    </Workbench>
  );
}

export default SignPdfTool;
