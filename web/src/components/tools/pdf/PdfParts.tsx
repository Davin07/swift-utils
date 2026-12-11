import type { ReactNode } from 'react';
import { DropZone } from '../../DropZone';

export const PDF_ACCEPT = 'application/pdf,.pdf';

type PdfDropZoneProps = {
  onFiles: (files: File[]) => void;
  multiple?: boolean;
  disabled?: boolean;
  label?: string;
  hint?: string;
};

export function PdfDropZone({
  onFiles,
  multiple = false,
  disabled = false,
  label = 'Drop a PDF or choose a file',
  hint = 'One PDF. Read here in the tab; nothing is sent anywhere.',
}: PdfDropZoneProps) {
  return <DropZone label={label} hint={hint} accept={PDF_ACCEPT} multiple={multiple} disabled={disabled} onFiles={onFiles} />;
}

export function PdfFactRow({ label, value, mono = true }: { label: string; value: ReactNode; mono?: boolean }) {
  return (
    <div className="meta-row">
      <dt>{label}</dt>
      <dd className={mono ? undefined : 'is-text'}>{value}</dd>
    </div>
  );
}
