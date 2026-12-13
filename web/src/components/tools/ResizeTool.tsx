import { useEffect, useState } from 'react';
import { ControlRow } from '../ControlRow';
import { DownloadButton } from '../DownloadButton';
import { DropZone } from '../DropZone';
import { ErrorNote } from '../ErrorNote';
import { FileSummary } from '../FileSummary';
import { Workbench } from '../Workbench';
import { deriveFilename, extensionFor } from '../../lib/filename';
import { decodeImageFile } from '../../lib/image';
import { encodeBitmap, FORMAT_LABEL, type EncodedImage } from '../../lib/encode';
import { sourceFormat } from '../../lib/validate';
import { ImagePreview } from './ImagePreview';
import { useEncodedResult } from './useEncodedResult';
import { useImageSource } from './useImageSource';

type ResizeResult = EncodedImage & { filename: string };
type Mode = 'pixels' | 'percent';

const MAX_EDGE = 8192;

function clamped(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function ResizeTool() {
  const { state, load, reset } = useImageSource(decodeImageFile);
  const [mode, setMode] = useState<Mode>('pixels');
  const [width, setWidth] = useState(1);
  const [height, setHeight] = useState(1);
  const [percent, setPercent] = useState(100);
  const [lock, setLock] = useState(true);

  useEffect(() => {
    if (state.kind !== 'ready') return;
    setWidth(state.width);
    setHeight(state.height);
    setPercent(100);
    setMode('pixels');
    setLock(true);
  }, [state]);

  const ready = state.kind === 'ready' ? state : null;
  const ratio = ready ? ready.width / ready.height : 1;

  const target = ready
    ? mode === 'percent'
      ? {
          width: clamped((ready.width * clamped(percent, 1, 400)) / 100, 1, MAX_EDGE),
          height: clamped((ready.height * clamped(percent, 1, 400)) / 100, 1, MAX_EDGE),
        }
      : { width: clamped(width, 1, MAX_EDGE), height: clamped(height, 1, MAX_EDGE) }
    : { width: 0, height: 0 };

  const format = ready ? sourceFormat(ready.family) : 'png';
  const quality = format === 'png' ? undefined : 0.9;

  const { result, busy, error } = useEncodedResult<ResizeResult>(
    ready,
    `${mode}:${target.width}:${target.height}:${percent}:${lock}`,
    async (bitmap) => {
      const encoded = await encodeBitmap(bitmap, {
        format,
        quality,
        width: target.width,
        height: target.height,
      });
      return {
        ...encoded,
        filename: deriveFilename(ready?.file.name ?? 'image', {
          suffix: `${target.width}x${target.height}`,
          extension: extensionFor(format),
        }),
      };
    },
  );

  const upscaling = ready ? target.width > ready.width || target.height > ready.height : false;

  const setWidthKeepingRatio = (value: number) => {
    const next = clamped(value, 1, MAX_EDGE);
    setWidth(next);
    if (lock) setHeight(clamped(next / ratio, 1, MAX_EDGE));
  };

  const setHeightKeepingRatio = (value: number) => {
    const next = clamped(value, 1, MAX_EDGE);
    setHeight(next);
    if (lock) setWidth(clamped(next * ratio, 1, MAX_EDGE));
  };

  return (
    <Workbench
      loaded={state.kind === 'ready'}
      stageLabel="Resize preview"
      controls={
        <>
          <ControlRow label="Size by" hint="Percent scales both sides together.">
            <div className="segmented" role="group" aria-label="Size by">
              <button type="button" aria-pressed={mode === 'pixels'} disabled={!ready} onClick={() => setMode('pixels')}>
                Pixels
              </button>
              <button type="button" aria-pressed={mode === 'percent'} disabled={!ready} onClick={() => setMode('percent')}>
                Percent
              </button>
            </div>
          </ControlRow>

          {mode === 'pixels' ? (
            <>
              <ControlRow label="Width" htmlFor="resize-width" value="px">
                <input
                  id="resize-width"
                  className="input input-number"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_EDGE}
                  value={width}
                  disabled={!ready}
                  onChange={(event) => setWidthKeepingRatio(Number(event.target.value))}
                />
              </ControlRow>
              <ControlRow label="Height" htmlFor="resize-height" value="px">
                <input
                  id="resize-height"
                  className="input input-number"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_EDGE}
                  value={height}
                  disabled={!ready}
                  onChange={(event) => setHeightKeepingRatio(Number(event.target.value))}
                />
              </ControlRow>
              <div className="checkbox-row">
                <input
                  id="resize-lock"
                  type="checkbox"
                  checked={lock}
                  disabled={!ready}
                  onChange={(event) => {
                    const next = event.target.checked;
                    setLock(next);
                    if (next) setHeight(clamped(width / ratio, 1, MAX_EDGE));
                  }}
                />
                <label htmlFor="resize-lock">Keep aspect ratio</label>
              </div>
            </>
          ) : (
            <ControlRow label="Scale" htmlFor="resize-percent" value={`${clamped(percent, 1, 400)}%`}>
              <input
                id="resize-percent"
                type="range"
                min={1}
                max={400}
                step={1}
                value={clamped(percent, 1, 400)}
                disabled={!ready}
                onChange={(event) => setPercent(Number(event.target.value))}
              />
            </ControlRow>
          )}

          <p className="note">
            Output keeps the source format ({ready ? FORMAT_LABEL[format] : 'PNG'}). JPEG, WebP and AVIF re-encode at
            90% quality.
          </p>
          {upscaling ? <p className="note note-strong">Enlarging covers more pixels but adds no detail.</p> : null}
        </>
      }
    >
      {state.kind !== 'ready' ? (
        <DropZone
          label="Drop an image, paste one, or choose a file"
          hint="One image. The preview updates as the size changes."
          disabled={state.kind === 'loading'}
          onFiles={(files) => void load(files)}
        />
      ) : (
        <>
          <div className="preview-well">
            <ImagePreview bitmap={state.bitmap} label={`Preview of ${state.file.name}`} />
          </div>
          <FileSummary
            fileName={state.file.name}
            source={{ bytes: state.bytes, width: state.width, height: state.height }}
            result={result ? { bytes: result.blob.size, width: result.width, height: result.height, format } : undefined}
            resultName={result?.filename}
            note={busy ? 'Resizing…' : error ? undefined : 'Ready to download.'}
          />
          {error ? <ErrorNote title="Resize failed" message={error} /> : null}
          <div className="btn-row">
            <DownloadButton blob={result?.blob ?? null} filename={result?.filename ?? 'resized.png'} disabled={busy} />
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

export default ResizeTool;
