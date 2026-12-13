import { useEffect, useState } from 'react';
import { DownloadButton } from '../DownloadButton';
import { DropZone } from '../DropZone';
import { ErrorNote } from '../ErrorNote';
import { FileSummary } from '../FileSummary';
import { Workbench } from '../Workbench';
import { deriveFilename, extensionFor } from '../../lib/filename';
import { bytesToBlob, decodeImageFile, readBytes } from '../../lib/image';
import { encodeBitmap } from '../../lib/encode';
import { hasExifPayload, stripJpegMetadata } from '../../lib/jpeg';
import { sourceFormat } from '../../lib/validate';
import { LocalImagePreview } from './LocalImagePreview';
import { errorMessage, useImageSource } from './useImageSource';

type StripResult = {
  blob: Blob;
  filename: string;
  bytes: number;
  format: 'jpeg' | 'png' | 'webp' | 'avif';
  lossless: boolean;
  removed: string[];
  stillHasExif: boolean;
};

export function StripTool() {
  const { state, load, reset } = useImageSource(decodeImageFile);
  const [result, setResult] = useState<StripResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = state.kind === 'ready' ? state : null;

  useEffect(() => {
    if (!ready) {
      setResult(null);
      setBusy(false);
      setError(null);
      return;
    }

    let alive = true;
    setBusy(true);
    setError(null);

    void (async () => {
      try {
        if (ready.family === 'jpeg') {
          const input = await readBytes(ready.file);
          const stripped = stripJpegMetadata(input);
          const blob = bytesToBlob(stripped.bytes, 'image/jpeg');
          if (!alive) return;
          setResult({
            blob,
            filename: deriveFilename(ready.file.name, { suffix: 'stripped', extension: 'jpg' }),
            bytes: blob.size,
            format: 'jpeg',
            lossless: true,
            removed: stripped.removed,
            stillHasExif: hasExifPayload(stripped.bytes),
          });
        } else {
          const format = sourceFormat(ready.family);
          const encoded = await encodeBitmap(ready.bitmap, {
            format,
            quality: format === 'png' ? undefined : 0.92,
          });
          if (!alive) return;
          setResult({
            blob: encoded.blob,
            filename: deriveFilename(ready.file.name, {
              suffix: 'stripped',
              extension: extensionFor(format),
            }),
            bytes: encoded.blob.size,
            format,
            lossless: false,
            removed: [],
            stillHasExif: false,
          });
        }
      } catch (cause) {
        if (!alive) return;
        setError(errorMessage(cause));
      } finally {
        if (alive) setBusy(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [ready]);

  const losslessNote =
    ready?.family === 'jpeg'
      ? result && result.removed.length === 0
        ? 'No metadata segments were found. The JPEG bytes are unchanged.'
        : result && result.lossless
          ? 'Lossless: the compressed image data and ICC profile are copied byte for byte.'
          : undefined
      : 'Not a JPEG, so the pixels pass through a canvas. This is not byte-for-byte, and the ICC profile is dropped with the rest.';

  return (
    <Workbench
      loaded={state.kind === 'ready'}
      stageLabel="Strip preview"
      controls={
        <>
          <p className="note note-strong">
            JPEG: the metadata segments are cut out of the file container. The image data is copied untouched, so there
            is no quality loss and the ICC colour profile is kept.
          </p>
          <p className="note">
            PNG, WebP, AVIF, GIF and BMP are re-encoded through a canvas, which drops EXIF, GPS, camera data and the ICC
            profile. The tool says which path it took above the download.
          </p>
          <p className="note">HEIC and RAW are not supported; export to JPEG or PNG first.</p>
        </>
      }
    >
      {state.kind !== 'ready' ? (
        <DropZone
          label="Drop an image, paste one, or choose a file"
          hint="One image. EXIF, GPS, XMP and comments are removed inside the tab."
          disabled={state.kind === 'loading'}
          onFiles={(files) => void load(files)}
        />
      ) : (
        <>
          <div className="preview-well">
            <LocalImagePreview
              file={state.file}
              width={state.width}
              height={state.height}
              label={`Preview of ${state.file.name}`}
            />
          </div>
          <FileSummary
            fileName={state.file.name}
            source={{ bytes: state.bytes, width: state.width, height: state.height }}
            result={result ? { bytes: result.bytes, width: state.width, height: state.height, format: result.format } : undefined}
            resultName={result?.filename}
            note={busy ? 'Stripping…' : error ? undefined : losslessNote}
          />
          {error ? <ErrorNote title="Strip failed" message={error} /> : null}
          {result ? (
            <p className="note">
              {result.lossless ? 'Lossless path' : 'Re-encoded path'}. Removed:{' '}
              {result.removed.length > 0 ? result.removed.join(', ') : result.lossless ? 'nothing to remove' : 'EXIF, GPS and camera fields'}. EXIF
              still present: {result.stillHasExif ? 'yes' : 'no'}.
            </p>
          ) : null}
          <div className="btn-row">
            <DownloadButton blob={result?.blob ?? null} filename={result?.filename ?? 'stripped.jpg'} disabled={busy} />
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

export default StripTool;
