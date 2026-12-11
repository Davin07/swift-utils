import { downloadBlob } from '../lib/image';

type DownloadButtonProps = {
  blob: Blob | Uint8Array | null;
  filename: string;
  label?: string;
  disabled?: boolean;
  mime?: string;
};

export function DownloadButton({ blob, filename, label = 'Download', disabled = false, mime }: DownloadButtonProps) {
  return (
    <button
      type="button"
      className="btn btn-primary"
      disabled={disabled || blob === null}
      aria-label={`${label} ${filename}`}
      onClick={() => {
        if (blob) downloadBlob(blob, filename, mime);
      }}
    >
      {label}
    </button>
  );
}
