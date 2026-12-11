import { useEffect, useState } from 'react';
import { supportsFormat, type OutputFormat } from '../../lib/encode';

/** Null until the browser's encoder support has been probed. */
export function useFormatSupport(format: OutputFormat): boolean | null {
  const [supported, setSupported] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    void supportsFormat(format).then((value) => {
      if (alive) setSupported(value);
    });
    return () => {
      alive = false;
    };
  }, [format]);

  return supported;
}
