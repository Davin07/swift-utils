import { useEffect, useRef, useState } from 'react';

type ComparePreviewProps = {
  source: ImageBitmap;
  result: ImageBitmap;
  sourceLabel: string;
  resultLabel: string;
  maxEdge?: number;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Split wipe between the source bitmap and the encoded result bitmap.
 * The divider follows the slider through a damped spring (slight settle),
 * and the 100% crop inset plus its registration rectangle track the same
 * displayed position every frame. Reduced motion snaps instantly. */
export function ComparePreview({ source, result, sourceLabel, resultLabel, maxEdge = 1200 }: ComparePreviewProps) {
  const sourceRef = useRef<HTMLCanvasElement>(null);
  const resultRef = useRef<HTMLCanvasElement>(null);
  const insetRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const posRef = useRef(50);
  const velRef = useRef(0);
  const draggingRef = useRef(false);
  const grabRef = useRef<{ value: number; x: number; width: number } | null>(null);
  const rafRef = useRef(0);
  const [target, setTarget] = useState(50);
  const [hintSeen, setHintSeen] = useState(false);

  // Fixed inspection region (right-center detail band): the inset always
  // compares this exact region, original left vs result right, and the
  // registration rectangle outlines it on the main image.
  const drawInset = () => {
    const canvas = insetRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.imageSmoothingEnabled = true;
    // Normalised rect, scaled per bitmap: the encoded result may be capped to a
    // different max edge, and pixel-based rects then sample a different region.
    const rect = { x: 0.68, y: 0.24, w: 0.29, h: 0.3 };
    context.drawImage(source, source.width * rect.x, source.height * rect.y, source.width * rect.w, source.height * rect.h, 0, 0, 240, 186);
    context.drawImage(
      result,
      result.width * rect.x,
      result.height * rect.y,
      result.width * rect.w,
      result.height * rect.h,
      240,
      0,
      240,
      186,
    );
  };

  const apply = (value: number) => {
    frameRef.current?.style.setProperty('--split', `${value}%`);
  };

  // Paint synchronously when the result canvas mounts, so the first visible
  // frame already holds both halves (no empty flash before useEffect runs).
  const paint = () => {
    const scale = Math.min(1, maxEdge / Math.max(source.width, source.height));
    const width = Math.max(1, Math.round(source.width * scale));
    const height = Math.max(1, Math.round(source.height * scale));
    for (const [ref, bitmap] of [
      [sourceRef, source],
      [resultRef, result],
    ] as const) {
      const canvas = ref.current;
      if (!canvas) continue;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const context = canvas.getContext('2d');
      if (!context) continue;
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, 0, 0, width, height);
    }
    drawInset();
  };

  useEffect(() => {
    paint();
    posRef.current = target;
    apply(target);
    frameRef.current?.setAttribute('data-painted', 'true');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, result, maxEdge]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const animateTo = (next: number) => {
    setTarget(next);
    setHintSeen(true);
    cancelAnimationFrame(rafRef.current);
    // A pointer drag must track the finger from the first frame; the spring is
    // for programmatic changes (keyboard) and release settle only.
    if (draggingRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      posRef.current = next;
      velRef.current = 0;
      apply(next);
      return;
    }
    const step = () => {
      velRef.current += (next - posRef.current) * 0.3;
      velRef.current *= 0.62;
      posRef.current = clamp(posRef.current + velRef.current, 0, 100);
      apply(posRef.current);
      if (Math.abs(next - posRef.current) > 0.05 || Math.abs(velRef.current) > 0.05) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        posRef.current = next;
        apply(next);
      }
    };
    rafRef.current = requestAnimationFrame(step);
  };

  // Final geometry from the first paint: the canvas default (300x150) otherwise
  // flashes before the effect resizes it, which reads as a size pop in clips.
  const scale = Math.min(1, maxEdge / Math.max(source.width, source.height));
  const canvasWidth = Math.max(1, Math.round(source.width * scale));
  const canvasHeight = Math.max(1, Math.round(source.height * scale));

  return (
    <div className="compare-wrap">
      <div className="compare-frame" ref={frameRef}>
        <canvas
          ref={sourceRef}
          width={canvasWidth}
          height={canvasHeight}
          className="compare-canvas"
          role="img"
          aria-label={sourceLabel}
        />
        <canvas
          ref={(node) => {
            resultRef.current = node;
            if (node) paint();
          }}
          width={canvasWidth}
          height={canvasHeight}
          className="compare-canvas is-result"
          role="img"
          aria-label={resultLabel}
        />
        <span className="compare-tag is-left" aria-hidden="true">
          Original
        </span>
        <span className="compare-tag is-right" aria-hidden="true">
          Compressed
        </span>
        <div className="compare-divider" aria-hidden="true" />
        <input
          id="compress-compare"
          className="compare-range"
          type="range"
          min={0}
          max={100}
          step={1}
          value={target}
          onChange={(event) => animateTo(Number(event.target.value))}
          onPointerDown={(event) => {
            // Own the drag: the native range would snap to the pointer and
            // discard the grab offset. preventDefault stops that default.
            event.preventDefault();
            const rect = event.currentTarget.getBoundingClientRect();
            grabRef.current = { value: target, x: event.clientX, width: rect.width || 1 };
            draggingRef.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const grab = grabRef.current;
            if (!draggingRef.current || !grab) return;
            const delta = ((event.clientX - grab.x) / grab.width) * 100;
            const next = clamp(grab.value + delta, 0, 100);
            setTarget(next);
            setHintSeen(true);
            cancelAnimationFrame(rafRef.current);
            posRef.current = next;
            velRef.current = 0;
            apply(next);
          }}
          onPointerUp={(event) => {
            draggingRef.current = false;
            grabRef.current = null;
            cancelAnimationFrame(rafRef.current);
            velRef.current = 0;
            // Freeze exactly where the pointer let go: no post-release creep.
            apply(posRef.current);
            event.currentTarget.releasePointerCapture?.(event.pointerId);
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
            grabRef.current = null;
            cancelAnimationFrame(rafRef.current);
            velRef.current = 0;
            apply(posRef.current);
          }}
        />
      </div>
      <label className="sr-only" htmlFor="compress-compare">
        Wipe between the original and the compressed result
      </label>
      <p className="compare-hint-caption" style={{ opacity: hintSeen ? 0 : 1 }}>
        Drag the handle to compare
      </p>
      <p className="inset-caption">
        {hintSeen ? `100% crop — your image · split at ${Math.round(target)}%` : '100% crop — your image'}
      </p>
      <div className="compare-inset" aria-hidden="true">
        <canvas ref={insetRef} width={480} height={186} />
        <span className="inset-title" hidden>
          100% crop
        </span>
        <span className="inset-half is-left">Original</span>
        <span className="inset-half is-right">Compressed</span>
      </div>
    </div>
  );
}
