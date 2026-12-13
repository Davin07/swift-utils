import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { ControlRow } from '../ControlRow';
import { DownloadButton } from '../DownloadButton';
import { DropZone } from '../DropZone';
import { ErrorNote } from '../ErrorNote';
import { FileSummary } from '../FileSummary';
import { Workbench } from '../Workbench';
import { fitRatio, moveRect, ratioOf, resizeRect, type Bounds, type Handle, type Rect } from '../../lib/crop';
import { deriveFilename, extensionFor } from '../../lib/filename';
import { decodeImageFile } from '../../lib/image';
import { encodeBitmap, type EncodedImage } from '../../lib/encode';
import { sourceFormat } from '../../lib/validate';
import { useEncodedResult } from './useEncodedResult';
import { useImageSource } from './useImageSource';

type Preset = 'free' | '1:1' | '4:5' | '16:9' | '9:16';
type CropResult = EncodedImage & { filename: string };
type DragState = { mode: 'move' | Handle; startX: number; startY: number; startRect: Rect; scaleX: number; scaleY: number };

const PRESETS: Preset[] = ['free', '1:1', '4:5', '16:9', '9:16'];

function isPreset(value: string): value is Preset {
  return (PRESETS as string[]).includes(value);
}

function initialRect(bounds: Bounds, preset: Preset): Rect {
  const ratio = ratioOf(preset);
  if (ratio !== null) return fitRatio(bounds, ratio);
  return { x: bounds.width * 0.1, y: bounds.height * 0.1, width: bounds.width * 0.8, height: bounds.height * 0.8 };
}

export function CropTool() {
  const { state, load, reset } = useImageSource(decodeImageFile);
  const [preset, setPreset] = useState<Preset>('free');
  const [rect, setRect] = useState<Rect | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<DragState | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.kind !== 'ready') return;
    setRect(initialRect({ width: state.width, height: state.height }, 'free'));
    setPreset('free');
  }, [state]);

  const ready = state.kind === 'ready' ? state : null;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !ready) return;
    const scale = Math.min(1, 1000 / Math.max(ready.width, ready.height));
    canvas.width = Math.max(1, Math.round(ready.width * scale));
    canvas.height = Math.max(1, Math.round(ready.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return;
    context.imageSmoothingQuality = 'high';
    context.drawImage(ready.bitmap, 0, 0, canvas.width, canvas.height);
  }, [ready]);

  useEffect(() => {
    if (!dragging || !ready) return;

    const bounds: Bounds = { width: ready.width, height: ready.height };

    const onMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = (event.clientX - drag.startX) * drag.scaleX;
      const dy = (event.clientY - drag.startY) * drag.scaleY;
      if (drag.mode === 'move') {
        setRect(moveRect(drag.startRect, dx, dy, bounds));
      } else {
        setRect(resizeRect(drag.startRect, drag.mode, dx, dy, bounds, ratioOf(preset)));
      }
    };

    const stop = () => {
      dragRef.current = null;
      setDragging(false);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
  }, [dragging, ready, preset]);

  const beginDrag = (event: ReactPointerEvent, mode: 'move' | Handle) => {
    if (!ready || !rect) return;
    const box = wrapRef.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return;
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = {
      mode,
      startX: event.clientX,
      startY: event.clientY,
      startRect: rect,
      scaleX: ready.width / box.width,
      scaleY: ready.height / box.height,
    };
    setDragging(true);
  };

  const nudge = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!ready || !rect) return;
    const step = event.shiftKey ? 20 : 5;
    const bounds: Bounds = { width: ready.width, height: ready.height };
    let dx = 0;
    let dy = 0;
    if (event.key === 'ArrowLeft') dx = -step;
    else if (event.key === 'ArrowRight') dx = step;
    else if (event.key === 'ArrowUp') dy = -step;
    else if (event.key === 'ArrowDown') dy = step;
    else if (event.key === 'Home') {
      event.preventDefault();
      setRect(initialRect(bounds, preset));
      return;
    } else {
      return;
    }

    event.preventDefault();
    if (event.shiftKey) {
      setRect(resizeRect(rect, 'se', dx, dy, bounds, ratioOf(preset)));
    } else {
      setRect(moveRect(rect, dx, dy, bounds));
    }
  };

  const format = ready ? sourceFormat(ready.family) : 'png';
  const quality = format === 'png' ? undefined : 0.92;
  const rectKey = rect
    ? `${Math.round(rect.x)}:${Math.round(rect.y)}:${Math.round(rect.width)}:${Math.round(rect.height)}`
    : 'none';
  const percent = ready && rect
    ? {
        left: (rect.x / ready.width) * 100,
        top: (rect.y / ready.height) * 100,
        width: (rect.width / ready.width) * 100,
        height: (rect.height / ready.height) * 100,
      }
    : { left: 0, top: 0, width: 0, height: 0 };

  const { result, busy, error } = useEncodedResult<CropResult>(ready && rect ? ready : null, rectKey, async (bitmap) => {
    if (!rect) throw new Error('Drag a crop box first.');
    const crop = {
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width: Math.max(1, Math.round(rect.width)),
      height: Math.max(1, Math.round(rect.height)),
    };
    const encoded = await encodeBitmap(bitmap, {
      format,
      quality,
      crop,
      width: crop.width,
      height: crop.height,
    });
    return {
      ...encoded,
      filename: deriveFilename(ready?.file.name ?? 'image', {
        suffix: 'crop',
        extension: extensionFor(format),
      }),
    };
  });

  const setRatio = (value: string) => {
    if (!isPreset(value) || !ready) return;
    setPreset(value);
    setRect(initialRect({ width: ready.width, height: ready.height }, value));
  };

  return (
    <Workbench
      loaded={state.kind === 'ready'}
      stageLabel="Crop preview"
      controls={
        <>
          <ControlRow label="Aspect ratio" htmlFor="crop-ratio" hint="Free drags both sides independently.">
            <select id="crop-ratio" className="select" value={preset} disabled={!ready} onChange={(event) => setRatio(event.target.value)}>
              <option value="free">Free</option>
              <option value="1:1">1:1</option>
              <option value="4:5">4:5</option>
              <option value="16:9">16:9</option>
              <option value="9:16">9:16</option>
            </select>
          </ControlRow>

          <ControlRow label="Selection" value={rect ? `${Math.round(rect.width)} × ${Math.round(rect.height)} px` : '—'}>
            <p className="control-hint">Drag the box to move it. Drag a corner to resize. Arrow keys nudge; Shift plus arrows resize.</p>
          </ControlRow>

          <p className="note">
            The crop is re-encoded and the rest of the pixels are dropped. Output keeps the source format at 92% quality
            for lossy formats.
          </p>
        </>
      }
    >
      {state.kind !== 'ready' ? (
        <DropZone
          label="Drop an image, paste one, or choose a file"
          hint="One image. The crop runs here, on your machine."
          disabled={state.kind === 'loading'}
          onFiles={(files) => void load(files)}
        />
      ) : (
        <>
          <div className="preview-well">
            <div className="crop-wrap" ref={wrapRef}>
              <canvas ref={canvasRef} className="preview-canvas" role="img" aria-label={`Crop preview of ${state.file.name}`} />
              {rect ? (
                <div
                  className="crop-box"
                  role="group"
                  tabIndex={0}
                  aria-label="Crop area. Drag to move. Arrow keys nudge, Shift plus arrow keys resize, Home resets."
                  style={{
                    left: `${percent.left}%`,
                    top: `${percent.top}%`,
                    width: `${percent.width}%`,
                    height: `${percent.height}%`,
                  }}
                  onPointerDown={(event) => beginDrag(event, 'move')}
                  onKeyDown={nudge}
                >
                  {(['nw', 'ne', 'sw', 'se'] as Handle[]).map((handle) => (
                    <span
                      key={handle}
                      className="crop-handle"
                      data-handle={handle}
                      onPointerDown={(event) => beginDrag(event, handle)}
                      aria-hidden="true"
                    />
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <FileSummary
            fileName={state.file.name}
            source={{ bytes: state.bytes, width: state.width, height: state.height }}
            result={result ? { bytes: result.blob.size, width: result.width, height: result.height, format } : undefined}
            resultName={result?.filename}
            note={busy ? 'Cropping…' : error ? undefined : 'Ready to download.'}
          />
          {error ? <ErrorNote title="Crop failed" message={error} /> : null}
          <div className="btn-row">
            <DownloadButton blob={result?.blob ?? null} filename={result?.filename ?? 'crop.jpg'} disabled={busy || !rect} />
            <button type="button" className="btn btn-secondary" onClick={reset}>
              Choose another image
            </button>
          </div>
        </>
      )}

      {state.kind === 'error' ? <ErrorNote title={state.title} message={state.message} /> : null}
    </Workbench>
  );
}

export default CropTool;
