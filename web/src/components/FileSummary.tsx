import { formatBytes, formatDelta } from '../lib/bytes';
import { FORMAT_LABEL, type OutputFormat } from '../lib/encode';

type FileSummaryProps = {
  fileName: string;
  source: { bytes: number; width?: number; height?: number };
  result?: { bytes: number; width?: number; height?: number; format?: OutputFormat };
  resultName?: string;
  resultDetail?: string;
  note?: string;
  readOnly?: boolean;
};

export function FileSummary({ fileName, source, result, resultName, resultDetail, note, readOnly = false }: FileSummaryProps) {
  const delta = result ? formatDelta(source.bytes, result.bytes) : null;
  const deltaClass = delta?.direction === 'smaller' ? 'receipt-delta is-smaller' : 'receipt-delta';

  if (readOnly) {
    return (
      <div className="receipt is-readonly">
        <div className="receipt-cell">
          <div className="receipt-label">File</div>
          <div className="receipt-name">{fileName}</div>
        </div>
        <div className="receipt-cell">
          <div className="receipt-label">Source</div>
          <div className="receipt-value">{formatBytes(source.bytes)}</div>
          {source.width && source.height ? (
            <div className="receipt-value">
              {source.width}×{source.height}
            </div>
          ) : null}
        </div>
        <div className="receipt-cell">
          <div className="receipt-label">Output</div>
          <div className="receipt-value">No file is written</div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="receipt">
        <div className="receipt-cell">
          <div className="receipt-label">{result ? 'Output file' : 'File'}</div>
          <div className="receipt-name">{resultName ?? fileName}</div>
          <div className="receipt-value receipt-meta">
            {result?.format ? `${FORMAT_LABEL[result.format]}${resultDetail ? ` · ${resultDetail}` : ''}` : '—'}
          </div>
        </div>
        <div className="receipt-cell">
          <div className="receipt-label">Source</div>
          <div className="receipt-value">{formatBytes(source.bytes)}</div>
          {source.width && source.height ? (
            <div className="receipt-value receipt-meta">
              {source.width}×{source.height}
              {fileName.includes('.') ? ` · ${fileName.split('.').pop()?.toUpperCase()}` : ''}
            </div>
          ) : null}
        </div>
        <div className="receipt-cell">
          <div className="receipt-label">Result</div>
          <div className="receipt-value">{result ? formatBytes(result.bytes) : 'Pending'}</div>
          {result?.width && result.height ? (
            <div className="receipt-value receipt-meta">
              {result.width}×{result.height}
              {result.format ? ` · ${FORMAT_LABEL[result.format]}` : ''}
              {resultDetail ? ` · ${resultDetail}` : ''}
            </div>
          ) : null}
        </div>
        <div className="receipt-cell">
          <div className="receipt-label">Change</div>
          <div className={deltaClass}>
            {result && delta
              ? `−${formatBytes(source.bytes - result.bytes)} (${delta.text})`
              : 'Pending'}
          </div>
        </div>
      </div>
      {result && source.bytes > 0 ? (
        <>
          <div className="receipt-bars" aria-hidden="true">
            <div className="receipt-bar-row">
              <span className="receipt-bar-label">Source</span>
              <div className="receipt-bar-wrap">
                <div className="receipt-bar-track">
                  <div className="receipt-bar is-source" style={{ width: '100%' }} />
                </div>
              </div>
            </div>
            <div className="receipt-bar-row">
              <span className="receipt-bar-label">Result</span>
              <div className="receipt-bar-wrap">
                <div className="receipt-bar-track">
                  <div
                    className="receipt-bar is-result"
                    style={{ width: `${Math.min(100, Math.max(2, (result.bytes / source.bytes) * 100))}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
          <p className="sr-only">
            The result is {Math.round((result.bytes / source.bytes) * 100)} percent of the source size.
          </p>
          <p className="note">Savings depend on the format and quality settings above. Lowest quality saves the most.</p>
        </>
      ) : null}
      {note ? (
        <p className="note" role="status" style={{ marginTop: 'var(--space-xs)' }}>
          {note}
        </p>
      ) : null}
    </div>
  );
}
