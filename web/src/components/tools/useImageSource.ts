import { useEffect, useRef, useState } from 'react';
import { closeBitmap } from '../../lib/image';
import { validateFile, type FileFamily } from '../../lib/validate';

export type ToolError = { title: string; message: string };

export type SourceState =
  | { kind: 'empty' }
  | { kind: 'loading' }
  | {
      kind: 'ready';
      file: File;
      bitmap: ImageBitmap;
      width: number;
      height: number;
      bytes: number;
      family: FileFamily;
    }
  | ({ kind: 'error' } & ToolError);

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error.';
}

/** Decodes one image for a tool island and keeps exactly one bitmap alive. */
export function useImageSource(decode: (file: File) => Promise<ImageBitmap>) {
  const [state, setState] = useState<SourceState>({ kind: 'empty' });
  const bitmapRef = useRef<ImageBitmap | null>(null);
  const requestRef = useRef(0);

  useEffect(
    () => () => {
      closeBitmap(bitmapRef.current);
      bitmapRef.current = null;
    },
    [],
  );

  const load = async (files: File[]) => {
    const file = files[0];
    if (!file) return;

    const verdict = validateFile(file);
    if (!verdict.ok) {
      setState({ kind: 'error', title: 'That file cannot be opened', message: verdict.message });
      return;
    }

    const request = requestRef.current + 1;
    requestRef.current = request;
    setState({ kind: 'loading' });

    try {
      const bitmap = await decode(file);
      if (requestRef.current !== request) {
        closeBitmap(bitmap);
        return;
      }
      closeBitmap(bitmapRef.current);
      bitmapRef.current = bitmap;
      setState({
        kind: 'ready',
        file,
        bitmap,
        width: bitmap.width,
        height: bitmap.height,
        bytes: file.size,
        family: verdict.family,
      });
    } catch (error) {
      if (requestRef.current !== request) return;
      setState({ kind: 'error', title: 'That file could not be decoded', message: errorMessage(error) });
    }
  };

  const reset = () => {
    requestRef.current += 1;
    closeBitmap(bitmapRef.current);
    bitmapRef.current = null;
    setState({ kind: 'empty' });
  };

  return { state, load, reset };
}
