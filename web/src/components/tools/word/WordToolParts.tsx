import { DownloadButton } from '../../DownloadButton';
import { DropZone } from '../../DropZone';

export const DOCX_ACCEPT = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document,.docx';

export function DocxDropZone({
  onFiles,
  disabled = false,
}: {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
}) {
  return (
    <DropZone
      label="Drop a .docx or choose a file"
      hint="One Word document. Read here in the tab; nothing is sent anywhere."
      accept={DOCX_ACCEPT}
      disabled={disabled}
      onFiles={(files) => {
        const file = files[0];
        if (file) onFiles([file]);
      }}
    />
  );
}

export function ConvertedOutput({
  value,
  filename,
  mime,
  label,
}: {
  value: string;
  filename: string;
  mime: string;
  label: string;
}) {
  return (
    <>
      <label className="control-label" htmlFor="docx-output">
        {label}
      </label>
      <textarea
        id="docx-output"
        className="docx-output"
        readOnly
        spellCheck={false}
        value={value}
        aria-label={label}
      />
      <DownloadButton blob={new Blob([value], { type: mime })} filename={filename} label="Download" />
    </>
  );
}
