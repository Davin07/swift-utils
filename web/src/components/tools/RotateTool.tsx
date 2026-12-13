import { useEffect, useRef, useState } from 'react';
import { ControlRow } from '../ControlRow';
import { DownloadButton } from '../DownloadButton';
import { DropZone } from '../DropZone';
import { ErrorNote } from '../ErrorNote';
import { FileSummary } from '../FileSummary';
import { Workbench } from '../Workbench';
import { deriveFilename, extensionFor } from '../../lib/filename';
import { decodeImageFile } from '../../lib/image';
import { encodeCanvas, type EncodedImage } from '../../lib/encode';
import { quarterDirection, rotatedBounds, type Quarter } from '../../lib/rotate';
import { sourceFormat } from '../../lib/validate';
import { useEncodedResult } from './useEncodedResult';
import { useImageSource } from './useImageSource';

type RotateResult = EncodedImage & { filename: string };

type Transform = {
  quarter: Quarter;
  flipH: boolean;
  flipV: boolean;
  straighten: number;
};

function paint(
  canvas: HTMLCanvasElement,
  bitmap: ImageBitmap,
  transform: Transform,
  scale: number,
  fill: string | null,
): void {
  const angle = transform.quarter + transform.straighten;
  const bounds = rotatedBounds(bitmap.width, bitmap.height, angle);
  canvas.width = Math.max(1, Math.round(bounds.width * scale));
  canvas.height = Math.max(1, Math.round(bounds.height * scale));

  const context = canvas.getContext('2d');
  if (!context) return;
  context.clearRect(0, 0, canvas.width, canvas.height);
  if (fill) {
    context.fillStyle = fill;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((angle * Math.PI) / 180);
  context.scale(transform.flipH ? -1 : 1, transform.flipV ? -1 : 1);
  const width = bitmap.width * scale;
  const height = bitmap.height * scale;
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, -width / 2, -height / 2, width, height);
}

export function RotateTool() {
  const { state, load, reset } = useImageSource(decodeImageFile);
  const [transform, setTransform] = useState<Transform>({ quarter: 0, flipH: false, flipV: false, straighten: 0 });
  const previewRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (state.kind !== 'ready') return;
    setTransform({ quarter: 0, flipH: false, flipV: false, straighten: 0 });
  }, [state]);

  const ready = state.kind === 'ready' ? state : null;

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !ready) return;
    const angle = transform.quarter + transform.straighten;
    const bounds = rotatedBounds(ready.width, ready.height, angle);
    const scale = Math.min(1, 1000 / Math.max(bounds.width, bounds.height));
    paint(canvas, ready.bitmap, transform, scale, null);
  }, [ready, transform]);

  const format = ready ? sourceFormat(ready.family) : 'png';
  const quality = format === 'png' ? undefined : 0.92;
  const angle = transform.quarter + transform.straighten;
  const outputBounds = ready ? rotatedBounds(ready.width, ready.height, angle) : { width: 0, height: 0 };

  const { result, busy, error } = useEncodedResult<RotateResult>(
    ready,
    `${transform.quarter}:${transform.flipH}:${transform.flipV}:${transform.straighten}`,
    async (bitmap) => {
      const canvas = document.createElement('canvas');
      paint(canvas, bitmap, transform, 1, format === 'jpeg' ? '#ffffff' : null);
      const blob = await encodeCanvas(canvas, format, quality);
      return {
        blob,
        width: canvas.width,
        height: canvas.height,
        filename: deriveFilename(ready?.file.name ?? 'image', {
          suffix: 'rotated',
          extension: extensionFor(format),
        }),
      };
    },
  );

  return (
    <Workbench
      loaded={state.kind === 'ready'}
      stageLabel="Rotate preview"
      controls={
        <>
          <ControlRow label="Quarter turns">
            <div className="btn-row">
              <button
                type="button"
                className="btn btn-secondary btn-small"
                disabled={!ready}
                onClick={() => setTransform((current) => ({ ...current, quarter: quarterDirection(current.quarter, 'left') }))}
              >
                Turn left
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-small"
                disabled={!ready}
                onClick={() => setTransform((current) => ({ ...current, quarter: quarterDirection(current.quarter, 'right') }))}
              >
                Turn right
              </button>
            </div>
          </ControlRow>

          <ControlRow label="Flip">
            <div className="btn-row">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={transform.flipH}
                  disabled={!ready}
                  onChange={(event) => setTransform((current) => ({ ...current, flipH: event.target.checked }))}
                />
                Horizontal
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={transform.flipV}
                  disabled={!ready}
                  onChange={(event) => setTransform((current) => ({ ...current, flipV: event.target.checked }))}
                />
                Vertical
              </label>
            </div>
          </ControlRow>

          <ControlRow
            label="Straighten"
            htmlFor="rotate-straighten"
            value={`${transform.straighten > 0 ? '+' : ''}${transform.straighten}°`}
            hint="The canvas grows so no corner is cut off."
          >
            <input
              id="rotate-straighten"
              type="range"
              min={-15}
              max={15}
              step={1}
              value={transform.straighten}
              disabled={!ready}
              onChange={(event) => setTransform((current) => ({ ...current, straighten: Number(event.target.value) }))}
            />
          </ControlRow>

          <p className="note">
            The file is re-encoded once. Straightening leaves the new corners transparent, or white for JPEG. Output is{' '}
            {outputBounds.width} × {outputBounds.height} px.
          </p>

          <button
            type="button"
            className="btn btn-secondary btn-small"
            disabled={!ready}
            onClick={() => setTransform({ quarter: 0, flipH: false, flipV: false, straighten: 0 })}
          >
            Reset transforms
          </button>
        </>
      }
    >
      {state.kind !== 'ready' ? (
        <DropZone
          label="Drop an image, paste one, or choose a file"
          hint="One image. Rotate by quarter turns, flip, or straighten within ±15°."
          disabled={state.kind === 'loading'}
          onFiles={(files) => void load(files)}
        />
      ) : (
        <>
          <div className="preview-well">
            <canvas ref={previewRef} className="preview-canvas" role="img" aria-label={`Rotate preview of ${state.file.name}`} />
          </div>
          <FileSummary
            fileName={state.file.name}
            source={{ bytes: state.bytes, width: state.width, height: state.height }}
            result={result ? { bytes: result.blob.size, width: result.width, height: result.height, format } : undefined}
            resultName={result?.filename}
            note={busy ? 'Rotating…' : error ? undefined : 'Ready to download.'}
          />
          {error ? <ErrorNote title="Rotate failed" message={error} /> : null}
          <div className="btn-row">
            <DownloadButton blob={result?.blob ?? null} filename={result?.filename ?? 'rotated.png'} disabled={busy} />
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

export default RotateTool;
