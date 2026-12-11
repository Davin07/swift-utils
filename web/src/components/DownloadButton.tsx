import { downloadBlob } from '../lib/image';

type DownloadButtonProps = {
  blob: Blob | Uint8Array | null;
  filename: string;
  label?: string;
  disabled?: boolean;
  mime?: string;
  variant?: 'primary' | 'secondary';
};

export function DownloadButton({
  blob,
  filename,
  label = 'Download',
  disabled = false,
  mime,
  variant = 'primary',
}: DownloadButtonProps) {
  return (
    <button
      type="button"
      className={`btn btn-${variant}`}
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
