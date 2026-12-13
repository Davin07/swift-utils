import { useEffect, useRef, useState } from 'react';
import { ControlRow } from '../ControlRow';
import { DownloadButton } from '../DownloadButton';
import { DropZone } from '../DropZone';
import { ErrorNote } from '../ErrorNote';
import { Workbench } from '../Workbench';
import { formatBytes, formatDelta } from '../../lib/bytes';
import { deriveFilename, extensionFor, uniqueName } from '../../lib/filename';
import { closeBitmap, decodeImageFile } from '../../lib/image';
import { encodeBitmap, isOutputFormat, type OutputFormat } from '../../lib/encode';
import { sourceFormat, validateFile, type FileFamily } from '../../lib/validate';
import { buildZip, type ZipEntry } from '../../lib/zip';
import { errorMessage } from './useImageSource';

type BatchFormat = 'keep' | OutputFormat;
type BatchStatus = 'queued' | 'working' | 'done' | 'error';

type BatchEntry = {
  id: string;
  file: File;
  family: FileFamily;
  status: BatchStatus;
  message?: string;
  outputBytes?: number;
  outputName?: string;
};

const MAX_FILES = 40;
const MAX_TOTAL_BYTES = 120 * 1024 * 1024;
const MAX_EDGE = 8192;

function isBatchFormat(value: string): value is BatchFormat {
  return value === 'keep' || isOutputFormat(value);
}

export function BatchTool() {
  const [entries, setEntries] = useState<BatchEntry[]>([]);
  const [format, setFormat] = useState<BatchFormat>('keep');
  const [quality, setQuality] = useState(80);
  const [maxEdge, setMaxEdge] = useState('');
  const [zip, setZip] = useState<Uint8Array | null>(null);
  const [busy, setBusy] = useState(false);
  const [zipError, setZipError] = useState<string | null>(null);
  const idRef = useRef(0);

  useEffect(() => {
    setEntries((current) =>
      current.length === 0
        ? current
        : current.map((entry) =>
            entry.status === 'error'
              ? entry
              : { ...entry, status: 'queued', outputBytes: undefined, outputName: undefined },
          ),
    );
    setZip(null);
  }, [format, quality, maxEdge]);

  const addFiles = (files: File[]) => {
    const additions: BatchEntry[] = [];
    const rejected: BatchEntry[] = [];
    let total = entries.reduce((sum, entry) => sum + entry.file.size, 0);
    let count = entries.length;

    for (const file of files) {
      if (count >= MAX_FILES) {
        rejected.push({
          id: `r${(idRef.current += 1)}`,
          file,
          family: 'unknown',
          status: 'error',
          message: `The batch is limited to ${MAX_FILES} files.`,
        });
        continue;
      }

      const verdict = validateFile(file);
      if (!verdict.ok) {
        rejected.push({
          id: `r${(idRef.current += 1)}`,
          file,
          family: 'unknown',
          status: 'error',
          message: verdict.message,
        });
        continue;
      }

      if (total + file.size > MAX_TOTAL_BYTES) {
        rejected.push({
          id: `r${(idRef.current += 1)}`,
          file,
          family: 'unknown',
          status: 'error',
          message: `The batch total is limited to ${formatBytes(MAX_TOTAL_BYTES)}. Remove a file first.`,
        });
        continue;
      }

      total += file.size;
      count += 1;
      additions.push({
        id: `f${(idRef.current += 1)}`,
        file,
        family: verdict.family,
        status: 'queued',
      });
    }

    if (additions.length > 0) {
      setEntries((current) => [...current, ...additions]);
      setZip(null);
      setZipError(null);
    }
    if (rejected.length > 0) setEntries((current) => [...current, ...rejected]);
  };

  const removeEntry = (id: string) => {
    setEntries((current) => current.filter((entry) => entry.id !== id));
    setZip(null);
  };

  const processAll = async () => {
    if (busy) return;
    const pending = entries.filter((entry) => entry.status !== 'error');
    if (pending.length === 0) {
      setZipError('Add at least one supported image first.');
      return;
    }

    setBusy(true);
    setZip(null);
    setZipError(null);

    const edgeValue = Number.parseInt(maxEdge, 10);
    const edgeLimit = Number.isFinite(edgeValue) && edgeValue > 0 ? Math.min(MAX_EDGE, edgeValue) : null;
    const archive: ZipEntry[] = [];
    const taken = new Set<string>();
    const done = new Map<string, { bytes: number; name: string }>();

    for (const entry of pending) {
      setEntries((current) =>
        current.map((item) => (item.id === entry.id ? { ...item, status: 'working', message: undefined } : item)),
      );

      let bitmap: ImageBitmap | null = null;
      try {
        bitmap = await decodeImageFile(entry.file);
        const target = format === 'keep' ? sourceFormat(entry.family) : format;
        const longest = Math.max(bitmap.width, bitmap.height);
        const scale = edgeLimit && longest > edgeLimit ? edgeLimit / longest : 1;
        const encoded = await encodeBitmap(bitmap, {
          format: target,
          quality: target === 'png' ? undefined : quality / 100,
          width: Math.max(1, Math.round(bitmap.width * scale)),
          height: Math.max(1, Math.round(bitmap.height * scale)),
        });

        const outputName = uniqueName(
          deriveFilename(entry.file.name, {
            suffix: edgeLimit ? `${edgeLimit}px` : 'converted',
            extension: extensionFor(target),
          }),
          taken,
        );
        archive.push({ name: outputName, data: new Uint8Array(await encoded.blob.arrayBuffer()) });
        done.set(entry.id, { bytes: encoded.blob.size, name: outputName });
      } catch (cause) {
        setEntries((current) =>
          current.map((item) =>
            item.id === entry.id ? { ...item, status: 'error', message: errorMessage(cause) } : item,
          ),
        );
      } finally {
        closeBitmap(bitmap);
      }
    }

    setEntries((current) =>
      current.map((item) => {
        const finished = done.get(item.id);
        return finished
          ? { ...item, status: 'done', outputBytes: finished.bytes, outputName: finished.name, message: undefined }
          : item;
      }),
    );

    if (archive.length === 0) {
      setZipError('No file could be converted. Check the messages in the list.');
    } else {
      try {
        setZip(await buildZip(archive));
      } catch (cause) {
        setZipError(`The ZIP could not be built: ${errorMessage(cause)}`);
      }
    }

    setBusy(false);
  };

  const processable = entries.filter((entry) => entry.status !== 'error');
  const working = entries.filter((entry) => entry.status === 'working').length;
  const finished = entries.filter((entry) => entry.status === 'done');
  const sourceTotal = processable.reduce((sum, entry) => sum + entry.file.size, 0);
  const outputTotal = finished.reduce((sum, entry) => sum + (entry.outputBytes ?? 0), 0);
  const delta = formatDelta(sourceTotal, outputTotal);
  const zipName = `swiftutils-batch-${new Date().toISOString().slice(0, 10)}.zip`;

  return (
    <Workbench
      loaded={entries.length > 0}
      stageLabel="Batch files"
      controls={
        <>
          <ControlRow
            label="Output format"
            htmlFor="batch-format"
            hint="Keep reads each source and writes the same format where it can."
          >
            <select
              id="batch-format"
              className="select"
              value={format}
              disabled={busy}
              onChange={(event) => {
                const value = event.target.value;
                if (isBatchFormat(value)) setFormat(value);
              }}
            >
              <option value="keep">Keep source format</option>
              <option value="jpeg">JPEG</option>
              <option value="webp">WebP</option>
              <option value="avif">AVIF</option>
              <option value="png">PNG</option>
            </select>
          </ControlRow>

          <ControlRow label="Quality" htmlFor="batch-quality" value={`${quality}%`} hint="PNG ignores this. Others re-encode.">
            <input
              id="batch-quality"
              type="range"
              min={5}
              max={100}
              step={1}
              value={quality}
              disabled={busy}
              onChange={(event) => setQuality(Number(event.target.value))}
            />
          </ControlRow>

          <ControlRow label="Longest edge" htmlFor="batch-edge" hint="Leave empty to keep the original dimensions.">
            <input
              id="batch-edge"
              className="input input-number"
              type="number"
              inputMode="numeric"
              min={16}
              max={MAX_EDGE}
              placeholder="No limit"
              value={maxEdge}
              disabled={busy}
              onChange={(event) => setMaxEdge(event.target.value)}
            />
          </ControlRow>

          <button type="button" className="btn btn-primary" disabled={busy || processable.length === 0} onClick={() => void processAll()}>
            {busy ? `Working… ${working} left` : `Convert ${processable.length} ${processable.length === 1 ? 'file' : 'files'}`}
          </button>

          <DownloadButton
            blob={zip}
            filename={zipName}
            label="Download ZIP"
            mime="application/zip"
            disabled={busy || zip === null}
            variant="secondary"
          />
          {zipError ? <ErrorNote title="Nothing to download" message={zipError} /> : null}
          <p className="note">
            Every file is re-encoded here. The ZIP is built in the tab with no server involved.
          </p>
        </>
      }
    >
      <DropZone
        label="Drop images, paste one, or choose files"
        hint={`Up to ${MAX_FILES} images and ${formatBytes(MAX_TOTAL_BYTES)} in total. HEIC and RAW are reported, not silently skipped.`}
        multiple
        disabled={busy}
        onFiles={addFiles}
      />

      {entries.length > 0 ? (
        <>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {entries.map((entry) => (
              <li className="batch-row" key={entry.id}>
                <div className="batch-body">
                  <p className="batch-name">{entry.file.name}</p>
                  <p className="batch-bytes">
                    {formatBytes(entry.file.size)}
                    {entry.outputBytes !== undefined ? ` to ${formatBytes(entry.outputBytes)}` : ''}
                    {entry.outputName ? `, saved as ${entry.outputName}` : ''}
                  </p>
                  {entry.message ? <p className="batch-error">{entry.message}</p> : null}
                </div>
                <div className="batch-side">
                  <span className="batch-status">
                    {entry.status === 'queued'
                      ? 'Waiting'
                      : entry.status === 'working'
                        ? 'Working'
                        : entry.status === 'done'
                          ? 'Done'
                          : 'Skipped'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-small"
                    disabled={busy}
                    aria-label={`Remove ${entry.file.name} from the batch`}
                    onClick={() => removeEntry(entry.id)}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <div className="totals">
            <span>
              {processable.length} {processable.length === 1 ? 'file' : 'files'} in
            </span>
            <span>
              Source <span className="mono">{formatBytes(sourceTotal)}</span>
            </span>
            <span>
              Output <span className="mono">{finished.length > 0 ? formatBytes(outputTotal) : '—'}</span>
            </span>
            <span>
              Change <span className="mono">{delta && finished.length > 0 ? delta.text : '—'}</span>
            </span>
          </div>
        </>
      ) : (
        <p className="note">The list appears here after you add files.</p>
      )}
    </Workbench>
  );
}

export default BatchTool;
