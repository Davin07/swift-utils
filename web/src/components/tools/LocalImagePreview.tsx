import { useEffect, useState } from 'react';

type LocalImagePreviewProps = {
  file: File;
  width: number;
  height: number;
  label: string;
};

/** Shows the user's own file without a second decode; the object URL is revoked on change. */
export function LocalImagePreview({ file, width, height, label }: LocalImagePreviewProps) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  if (!url) return null;
  return <img src={url} width={width} height={height} alt={label} className="preview-canvas" />;
}
