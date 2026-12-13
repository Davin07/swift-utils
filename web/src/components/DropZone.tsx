import { useEffect, useRef, useState } from 'react';

type DropZoneProps = {
  label: string;
  hint: string;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  sample?: { url: string; name: string };
  onFiles: (files: File[]) => void;
};

const DEFAULT_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/gif,image/bmp';

const FORMAT_LABELS: Record<string, string> = {
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
  'image/webp': 'WebP',
  'image/avif': 'AVIF',
  'image/gif': 'GIF',
  'image/bmp': 'BMP',
  'image/svg+xml': 'SVG',
  'image/tiff': 'TIFF',
  'application/pdf': 'PDF',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'application/msword': 'DOC',
};

function formatChips(accept: string): string[] {
  const labels = accept
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .map((type) => FORMAT_LABELS[type] ?? (type.startsWith('.') ? type.slice(1).toUpperCase() : null))
    .filter((label): label is string => label !== null);
  return [...new Set(labels)];
}

export function DropZone({
  label,
  hint,
  accept = DEFAULT_ACCEPT,
  multiple = false,
  disabled = false,
  sample,
  onFiles,
}: DropZoneProps) {
  const chips = formatChips(accept);
  const inputRef = useRef<HTMLInputElement>(null);
  const [isOver, setIsOver] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const dragDepth = useRef(0);

  useEffect(() => {
    if (disabled) return;

    const onPaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (const item of items) {
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file) files.push(file);
        }
      }
      if (files.length > 0) {
        event.preventDefault();
        onFiles(multiple ? files : files.slice(0, 1));
      }
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [disabled, multiple, onFiles]);

  const loadSample = async () => {
    if (!sample || loadingSample) return;
    setLoadingSample(true);
    try {
      const response = await fetch(sample.url);
      if (!response.ok) return;
      const blob = await response.blob();
      onFiles([new File([blob], sample.name, { type: blob.type || 'image/jpeg' })]);
    } catch {
      // Sample unavailable; the file picker remains the primary path.
    } finally {
      setLoadingSample(false);
    }
  };

  const takeFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const files = Array.from(list);
    onFiles(multiple ? files : files.slice(0, 1));
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <>
    <div
      className={`dropzone${isOver ? ' is-over' : ''}`}
      onDragEnter={(event) => {
        if (disabled) return;
        event.preventDefault();
        dragDepth.current += 1;
        setIsOver(true);
      }}
      onDragOver={(event) => {
        if (disabled) return;
        event.preventDefault();
      }}
      onDragLeave={(event) => {
        event.preventDefault();
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setIsOver(false);
      }}
      onDrop={(event) => {
        if (disabled) return;
        event.preventDefault();
        dragDepth.current = 0;
        setIsOver(false);
        takeFiles(event.dataTransfer?.files ?? null);
      }}
    >
      <svg className="dropzone-glyph" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
        <path
          d="M24 30V8M15 17l9-9 9 9M8 34h32v8H8z"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <p className="dropzone-title">
        <span className={isOver ? 'is-tucked' : undefined}>{label}</span>
        <span className={isOver ? undefined : 'is-tucked'}>Release to load your image</span>
      </p>
      <p className="dropzone-hint">{hint}</p>
      {chips.length > 0 ? (
        <p className="dropzone-formats">
          {chips.map((format) => (
            <span className="dropzone-format" key={format}>
              {format}
            </span>
          ))}
        </p>
      ) : null}
      <button
        type="button"
        className="btn btn-primary"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        {multiple ? 'Choose files' : 'Choose a file'}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        aria-label={label}
        onChange={(event) => takeFiles(event.target.files)}
      />
    </div>
      {sample ? (
        <button
          type="button"
          className="dropzone-sample-button"
          disabled={disabled || loadingSample}
          onClick={() => void loadSample()}
          aria-label="Use the sample photo"
        >
          <img className="dropzone-sample-img" src={sample.url} alt="" width="1200" height="900" loading="lazy" />
          <span className="dropzone-sample-text">
            <strong>alpine-lake.jpg</strong>
            <span>{loadingSample ? 'Loading sample…' : '385 kB · sample photo'}</span>
          </span>
          <span className="dropzone-sample-action" aria-hidden="true">
            Load
          </span>
        </button>
      ) : null}
    </>
  );
}
