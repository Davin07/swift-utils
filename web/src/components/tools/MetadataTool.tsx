import { useEffect, useRef, useState } from 'react';
import { DropZone } from '../DropZone';
import { ErrorNote } from '../ErrorNote';
import { FileSummary } from '../FileSummary';
import { Workbench } from '../Workbench';
import { decodeImageFile } from '../../lib/image';
import { hasIccProfile, readImageMetadata, type ImageMetadata } from '../../lib/exif';
import { LocalImagePreview } from './LocalImagePreview';
import { useImageSource } from './useImageSource';

const MIME_BY_FAMILY: Record<string, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  bmp: 'image/bmp',
};

const FORMAT_BY_FAMILY: Record<string, string> = {
  jpeg: 'JPEG',
  png: 'PNG',
  webp: 'WebP',
  avif: 'AVIF',
  gif: 'GIF (first frame)',
  bmp: 'BMP',
};

export function MetadataTool() {
  const { state, load } = useImageSource(decodeImageFile);
  const inputRef = useRef<HTMLInputElement>(null);
  const [meta, setMeta] = useState<ImageMetadata | null>(null);
  const [profile, setProfile] = useState('Not checked yet');
  const [readError, setReadError] = useState<string | null>(null);

  const ready = state.kind === 'ready' ? state : null;

  useEffect(() => {
    if (!ready) {
      setMeta(null);
      setReadError(null);
      return;
    }

    let alive = true;
    setMeta(null);
    setReadError(null);

    void (async () => {
      try {
        const [parsed, head] = await Promise.all([
          readImageMetadata(ready.file),
          ready.file.slice(0, 262_144).arrayBuffer(),
        ]);
        if (!alive) return;
        const mime = ready.file.type || MIME_BY_FAMILY[ready.family] || '';
        setMeta(parsed);
        setProfile(
          hasIccProfile(new Uint8Array(head), mime)
            ? 'ICC profile embedded'
            : 'No embedded profile; sRGB is assumed',
        );
      } catch {
        if (!alive) return;
        setMeta({ groups: [], gps: null });
        setReadError('The metadata could not be read from this file. Dimensions still come from the decoded image.');
      }
    })();

    return () => {
      alive = false;
    };
  }, [ready]);

  const takeFile = (files: File[]) => {
    void load(files);
  };

  return (
    <Workbench
      loaded={state.kind === 'ready'}
      stageLabel="Metadata"
      controls={
        <>
          <p className="note note-strong">This tool only reads the file. Nothing is written and nothing leaves the tab.</p>
          <p className="note">
            GPS coordinates are treated as sensitive: they are shown in a warning, not tucked into a table.
          </p>
          <button type="button" className="btn btn-secondary" disabled={!ready} onClick={() => inputRef.current?.click()}>
            Choose another image
          </button>
          <input
            ref={inputRef}
            type="file"
            className="sr-only"
            tabIndex={-1}
            accept="image/jpeg,image/png,image/webp,image/avif,image/gif,image/bmp"
            aria-label="Choose another image"
            onChange={(event) => {
              const files = event.target.files ? Array.from(event.target.files) : [];
              if (files.length > 0) takeFile(files);
              event.target.value = '';
            }}
          />
          <p className="note">
            Ready to remove these fields? <a href="/image/strip-metadata">Strip metadata</a>.
          </p>
        </>
      }
    >
      {state.kind !== 'ready' ? (
        <DropZone
          label="Drop an image, paste one, or choose a file"
          hint="One image. EXIF, camera, GPS, dimensions and colour profile are read in the tab."
          disabled={state.kind === 'loading'}
          onFiles={takeFile}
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
            readOnly
          />

          <div className="metadata-sections">
            <section className="meta-section" aria-labelledby="meta-file">
              <h2 id="meta-file">File</h2>
              <dl className="meta-list">
                <div className="meta-row">
                  <dt>Format</dt>
                  <dd>{FORMAT_BY_FAMILY[state.family] ?? state.file.type ?? 'Unknown'}</dd>
                </div>
                <div className="meta-row">
                  <dt>Dimensions</dt>
                  <dd>
                    {state.width} × {state.height}
                  </dd>
                </div>
                <div className="meta-row">
                  <dt>Colour profile</dt>
                  <dd>{profile}</dd>
                </div>
              </dl>
            </section>

            {meta?.groups.map((group) => (
              <section className="meta-section" key={group.title} aria-labelledby={`meta-${group.title}`}>
                <h2 id={`meta-${group.title}`}>{group.title}</h2>
                <dl className="meta-list">
                  {group.rows.map((row) => (
                    <div className="meta-row" key={row.label}>
                      <dt>{row.label}</dt>
                      <dd className={group.title === 'Camera' ? 'is-text' : undefined}>{row.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>

          {readError ? <ErrorNote title="Metadata unreadable" message={readError} /> : null}

          {meta && meta.groups.length === 0 && !readError ? (
            <p className="note">No EXIF camera or capture fields were found in this file.</p>
          ) : null}

          {meta?.gps ? (
            <section className="warning" aria-labelledby="gps-warning">
              <h2 className="warning-title" id="gps-warning">
                Location data found
              </h2>
              <p>This file embeds GPS coordinates. Anyone who receives the original can see where it was taken.</p>
              <p className="mono">
                {meta.gps.latitude.toFixed(5)}, {meta.gps.longitude.toFixed(5)}
              </p>
              <p>
                <a href="/image/strip-metadata">Remove the location data</a>
              </p>
            </section>
          ) : (
            <p className="note">No GPS coordinates were found in this file.</p>
          )}
        </>
      )}

      {state.kind === 'error' ? <ErrorNote title={state.title} message={state.message} /> : null}
    </Workbench>
  );
}

export default MetadataTool;
