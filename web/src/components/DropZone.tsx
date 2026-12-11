import { useEffect, useRef, useState } from 'react';

type DropZoneProps = {
  label: string;
  hint: string;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
};

const DEFAULT_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/gif,image/bmp';

export function DropZone({
  label,
  hint,
  accept = DEFAULT_ACCEPT,
  multiple = false,
  disabled = false,
  onFiles,
}: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isOver, setIsOver] = useState(false);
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

  const takeFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const files = Array.from(list);
    onFiles(multiple ? files : files.slice(0, 1));
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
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
      <p className="dropzone-title">{label}</p>
      <p className="dropzone-hint">{hint}</p>
      <button
        type="button"
        className="btn btn-secondary"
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
  );
}
