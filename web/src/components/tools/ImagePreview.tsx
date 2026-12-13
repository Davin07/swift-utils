import { useEffect, useRef } from 'react';

type ImagePreviewProps = {
  bitmap: ImageBitmap;
  label: string;
  maxEdge?: number;
};

/** Draws the loaded bitmap into a canvas scaled for the preview pane. */
export function ImagePreview({ bitmap, label, maxEdge = 1200 }: ImagePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  }, [bitmap, maxEdge]);

  // Reserve the final box on first paint; the canvas default 300x150 otherwise
  // flashes before the effect sizes it.
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  return <canvas ref={canvasRef} width={width} height={height} className="preview-canvas" role="img" aria-label={label} />;
}
