import { useEffect, useState, type CSSProperties } from 'react';
import { ControlRow } from '../ControlRow';
import { DownloadButton } from '../DownloadButton';
import { DropZone } from '../DropZone';
import { ErrorNote } from '../ErrorNote';
import { FileSummary } from '../FileSummary';
import { Workbench } from '../Workbench';
import { extensionFor, deriveFilename } from '../../lib/filename';
import { decodeImageFile } from '../../lib/image';
import {
  encodeBitmap,
  FORMAT_LABEL,
  isOutputFormat,
  type EncodedImage,
  type OutputFormat,
} from '../../lib/encode';
import { ComparePreview } from './ComparePreview';
import { ImagePreview } from './ImagePreview';
import { useEncodedResult } from './useEncodedResult';
import { useFormatSupport } from './useFormatSupport';
import { useImageSource } from './useImageSource';

type CompressResult = EncodedImage & { filename: string };

export function CompressTool() {
  const { state, load, reset } = useImageSource(decodeImageFile);
  const [format, setFormat] = useState<OutputFormat>('jpeg');
  const [quality, setQuality] = useState(80);

  const ready = state.kind === 'ready' ? state : null;
  const supported = useFormatSupport(format);

  const supportKey = supported === null ? 'probing' : String(supported);
  const { result, busy, error } = useEncodedResult<CompressResult>(ready, `${format}:${quality}:${supportKey}`, async (bitmap) => {
    if (supported === false) {
      throw new Error(`This browser cannot encode ${FORMAT_LABEL[format]}. Choose another format.`);
    }
    const encoded = await encodeBitmap(bitmap, { format, quality: quality / 100 });
    return {
      ...encoded,
      filename: deriveFilename(ready?.file.name ?? 'image', {
        suffix: 'compressed',
        extension: extensionFor(format),
      }),
    };
  });

  const lossless = format === 'png';

  const [resultBitmap, setResultBitmap] = useState<ImageBitmap | null>(null);
  const resultBlob = result?.blob ?? null;
  useEffect(() => {
    if (!resultBlob) {
      setResultBitmap(null);
      return;
    }
    let cancelled = false;
    let decoded: ImageBitmap | undefined;
    createImageBitmap(resultBlob)
      .then((bitmap) => {
        if (cancelled) {
          bitmap.close();
          return;
        }
        decoded = bitmap;
        setResultBitmap(bitmap);
      })
      .catch(() => {
        if (!cancelled) setResultBitmap(null);
      });
    return () => {
      cancelled = true;
      decoded?.close();
    };
  }, [resultBlob]);

  return (
    <Workbench
      loaded={state.kind === 'ready'}
      stageLabel="Compression preview"
      controls={
        <>
          <ControlRow label="Target format" htmlFor="compress-format" hint="The output extension follows this choice.">
            <select
              id="compress-format"
              className="select"
              value={format}
              onChange={(event) => {
                const value = event.target.value;
                if (isOutputFormat(value)) setFormat(value);
              }}
            >
              <option value="jpeg">JPEG</option>
              <option value="webp">WebP</option>
              <option value="avif">AVIF</option>
              <option value="png">PNG</option>
            </select>
          </ControlRow>

          <ControlRow
            label="Quality"
            htmlFor="compress-quality"
            value={`${quality}%`}
            hint={lossless ? 'PNG is lossless; the quality slider has no effect.' : 'Lower values trade detail for a smaller file.'}
          >
            <input
              id="compress-quality"
              className="range-fill"
              style={{ '--fill': `${Math.round(((quality - 5) / 95) * 100)}%` } as CSSProperties}
              type="range"
              min={5}
              max={100}
              step={1}
              value={quality}
              disabled={lossless}
              onChange={(event) => setQuality(Number(event.target.value))}
            />
            <div className="slider-ticks" aria-hidden="true">
              <span>Low</span>
              <span>50%</span>
              <span>High</span>
            </div>
          </ControlRow>

          <details className="panel-details">
            <summary>Quality notes</summary>
            <p className="note">
              Most photos stay identical at 80% quality. Below 50%, softness shows in foliage and text, so check the
              100% crop.
            </p>
            <p className="note">JPEG is smallest for photos. PNG keeps exact pixels and suits screenshots and line art.</p>
          </details>
          <p className="panel-summary" key={result ? 'settled' : 'pending'}>
            <span>
              {result ? (
                <>Download includes the full-size result.</>
              ) : (
                <>
                  Output will be: <strong>your image, compressed</strong>
                </>
              )}
            </span>
            <span>
              {FORMAT_LABEL[format]} at {lossless ? 'lossless' : `${quality}%`}
            </span>
          </p>

          {supported === false ? (
            <ErrorNote title="Format not available" message={`This browser cannot encode ${FORMAT_LABEL[format]}. Try WebP or JPEG.`} />
          ) : null}
        </>
      }
    >
      {state.kind !== 'ready' ? (
        <DropZone
          label="Drag an image here, or paste one"
          hint="One image. Processed in this tab; nothing is sent anywhere."
          disabled={state.kind === 'loading'}
          sample={{ url: '/images/photo-original.jpg', name: 'alpine-lake.jpg' }}
          onFiles={(files) => void load(files)}
        />
      ) : (
        <>
          <div className="preview-well">
            {resultBitmap ? (
              <ComparePreview
                source={state.bitmap}
                result={resultBitmap}
                sourceLabel={`Original ${state.file.name} compared with the compressed result`}
                resultLabel={`Compressed result of ${state.file.name}`}
              />
            ) : (
              <ImagePreview bitmap={state.bitmap} label={`Preview of ${state.file.name}`} />
            )}
          </div>
          <FileSummary
            fileName={state.file.name}
            source={{ bytes: state.bytes, width: state.width, height: state.height }}
            result={result ? { bytes: result.blob.size, width: result.width, height: result.height, format } : undefined}
            resultName={result?.filename}
            resultDetail={result ? (lossless ? 'lossless' : `${quality}%`) : undefined}
            note={busy ? 'Encoding…' : error ? undefined : 'Ready to download.'}
          />
          {error ? <ErrorNote title="Encoding failed" message={error} /> : null}
          <div className="btn-row">
            <DownloadButton blob={result?.blob ?? null} filename={result?.filename ?? 'compressed.jpg'} disabled={busy} />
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

export default CompressTool;
