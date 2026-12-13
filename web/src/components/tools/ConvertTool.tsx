import { useState } from 'react';
import { ControlRow } from '../ControlRow';
import { DownloadButton } from '../DownloadButton';
import { DropZone } from '../DropZone';
import { ErrorNote } from '../ErrorNote';
import { FileSummary } from '../FileSummary';
import { Workbench } from '../Workbench';
import { deriveFilename, extensionFor } from '../../lib/filename';
import { decodeImageFile } from '../../lib/image';
import {
  encodeBitmap,
  FORMAT_LABEL,
  FORMAT_TRANSPARENCY,
  isOutputFormat,
  type EncodedImage,
  type OutputFormat,
} from '../../lib/encode';
import { ImagePreview } from './ImagePreview';
import { useEncodedResult } from './useEncodedResult';
import { useFormatSupport } from './useFormatSupport';
import { useImageSource } from './useImageSource';

type ConvertResult = EncodedImage & { filename: string };

export function ConvertTool() {
  const { state, load, reset } = useImageSource(decodeImageFile);
  const [format, setFormat] = useState<OutputFormat>('webp');
  const [quality, setQuality] = useState(85);

  const ready = state.kind === 'ready' ? state : null;
  const supported = useFormatSupport(format);
  const lossless = format === 'png';

  const supportKey = supported === null ? 'probing' : String(supported);
  const { result, busy, error } = useEncodedResult<ConvertResult>(ready, `${format}:${quality}:${supportKey}`, async (bitmap) => {
    if (supported === false) {
      throw new Error(`This browser cannot encode ${FORMAT_LABEL[format]}. Choose another format.`);
    }
    const encoded = await encodeBitmap(bitmap, { format, quality: quality / 100 });
    return {
      ...encoded,
      filename: deriveFilename(ready?.file.name ?? 'image', {
        suffix: 'converted',
        extension: extensionFor(format),
      }),
    };
  });

  return (
    <Workbench
      loaded={state.kind === 'ready'}
      stageLabel="Conversion preview"
      controls={
        <>
          <ControlRow label="Output format" htmlFor="convert-format">
            <select
              id="convert-format"
              className="select"
              value={format}
              disabled={!ready}
              onChange={(event) => {
                const value = event.target.value;
                if (isOutputFormat(value)) setFormat(value);
              }}
            >
              <option value="png">PNG</option>
              <option value="jpeg">JPEG</option>
              <option value="webp">WebP</option>
              <option value="avif">AVIF</option>
            </select>
          </ControlRow>

          <ControlRow
            label="Quality"
            htmlFor="convert-quality"
            value={`${quality}%`}
            hint={lossless ? 'PNG is lossless; the quality slider has no effect.' : 'Applies to JPEG, WebP and AVIF.'}
          >
            <input
              id="convert-quality"
              type="range"
              min={5}
              max={100}
              step={1}
              value={quality}
              disabled={!ready || lossless}
              onChange={(event) => setQuality(Number(event.target.value))}
            />
          </ControlRow>

          <p className="note note-strong">{FORMAT_TRANSPARENCY[format]}</p>
          <p className="note">The pixels are re-encoded, so EXIF and GPS do not survive.</p>

          {supported === false ? (
            <ErrorNote title="Format not available" message={`This browser cannot encode ${FORMAT_LABEL[format]}. Try WebP or JPEG.`} />
          ) : null}
        </>
      }
    >
      {state.kind !== 'ready' ? (
        <DropZone
          label="Drop an image, paste one, or choose a file"
          hint="GIF and BMP are read on their first frame. HEIC and RAW are not supported."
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
          {error ? <ErrorNote title="Conversion failed" message={error} /> : null}
          <div className="btn-row">
            <DownloadButton blob={result?.blob ?? null} filename={result?.filename ?? 'converted.webp'} disabled={busy} />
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

export default ConvertTool;
