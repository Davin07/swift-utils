import { useEffect, useRef, useState } from 'react';
import { errorMessage, type SourceState } from './useImageSource';

type ReadyState = Extract<SourceState, { kind: 'ready' }>;

/**
 * Re-encodes whenever the source or the settings key changes, with a short
 * debounce so dragging a slider does not queue every intermediate frame.
 */
export function useEncodedResult<T>(
  ready: ReadyState | null,
  settingsKey: string,
  produce: (bitmap: ImageBitmap) => Promise<T>,
) {
  const [result, setResult] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const produceRef = useRef(produce);
  produceRef.current = produce;

  useEffect(() => {
    if (!ready) {
      setResult(null);
      setBusy(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setResult(null);
    setError(null);
    setBusy(true);

    const timer = window.setTimeout(() => {
      void produceRef
        .current(ready.bitmap)
        .then((value) => {
          if (cancelled) return;
          setResult(value);
          setBusy(false);
        })
        .catch((cause: unknown) => {
          if (cancelled) return;
          setError(errorMessage(cause));
          setBusy(false);
        });
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [ready, settingsKey]);

  return { result, busy, error };
}
