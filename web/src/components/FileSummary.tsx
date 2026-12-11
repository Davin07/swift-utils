import { formatBytes, formatDelta } from '../lib/bytes';
import { FORMAT_LABEL, type OutputFormat } from '../lib/encode';

type FileSummaryProps = {
  fileName: string;
  source: { bytes: number; width?: number; height?: number };
  result?: { bytes: number; width?: number; height?: number; format?: OutputFormat };
  resultName?: string;
  note?: string;
  readOnly?: boolean;
};

export function FileSummary({ fileName, source, result, resultName, note, readOnly = false }: FileSummaryProps) {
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
              {source.width} × {source.height}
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
          <div className="receipt-label">File</div>
          <div className="receipt-name">{resultName ?? fileName}</div>
        </div>
        <div className="receipt-cell">
          <div className="receipt-label">Source</div>
          <div className="receipt-value">{formatBytes(source.bytes)}</div>
          {source.width && source.height ? (
            <div className="receipt-value">
              {source.width} × {source.height}
            </div>
          ) : null}
        </div>
        <div className="receipt-cell">
          <div className="receipt-label">Result</div>
          <div className="receipt-value">{result ? formatBytes(result.bytes) : 'Pending'}</div>
          {result?.width && result.height ? (
            <div className="receipt-value">
              {result.width} × {result.height}
              {result.format ? ` ${FORMAT_LABEL[result.format]}` : ''}
            </div>
          ) : null}
        </div>
        <div className="receipt-cell">
          <div className="receipt-label">Change</div>
          <div className={deltaClass}>{delta ? delta.text : 'Pending'}</div>
        </div>
      </div>
      {note ? (
        <p className="note" role="status" style={{ marginTop: 'var(--space-xs)' }}>
          {note}
        </p>
      ) : null}
    </div>
  );
}
