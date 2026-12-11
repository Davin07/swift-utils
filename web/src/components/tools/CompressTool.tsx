import { useState } from 'react';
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

  return (
    <Workbench
      stageLabel="Compression preview"
      controls={
        <>
          <ControlRow label="Target format" htmlFor="compress-format" hint="The output extension follows this choice.">
            <select
              id="compress-format"
              className="select"
              value={format}
              disabled={!ready}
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
              type="range"
              min={5}
              max={100}
              step={1}
              value={quality}
              disabled={!ready || lossless}
              onChange={(event) => setQuality(Number(event.target.value))}
            />
          </ControlRow>

          <p className="note">
            Dimensions stay the same. The file is re-encoded, so EXIF, GPS and the camera fields are dropped.
          </p>

          {supported === false ? (
            <ErrorNote title="Format not available" message={`This browser cannot encode ${FORMAT_LABEL[format]}. Try WebP or JPEG.`} />
          ) : null}
        </>
      }
    >
      {state.kind !== 'ready' ? (
        <DropZone
          label="Drop an image, paste one, or choose a file"
          hint="One image. Processed here in the tab; nothing is sent anywhere."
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
