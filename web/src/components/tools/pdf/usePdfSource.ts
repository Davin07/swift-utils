import { useState } from 'react';
import { loadPdfLib } from '../../../lib/pdf/load';
import { explainPdfError, validatePdfFile } from '../../../lib/pdf/validate';

export type PdfReady = {
  kind: 'ready';
  file: File;
  bytes: Uint8Array;
  pageCount: number;
};

export type PdfState =
  | { kind: 'empty' }
  | { kind: 'loading' }
  | PdfReady
  | { kind: 'error'; title: string; message: string };

export function usePdfSource() {
  const [state, setState] = useState<PdfState>({ kind: 'empty' });

  const load = async (files: File[]) => {
    const file = files[0];
    if (!file) return;

    setState({ kind: 'loading' });
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const verdict = validatePdfFile(file, bytes);
      if (!verdict.ok) {
        setState({ kind: 'error', title: 'That file cannot be opened', message: verdict.message });
        return;
      }

      const { PDFDocument } = await loadPdfLib();
      const document = await PDFDocument.load(bytes, { updateMetadata: false });
      setState({ kind: 'ready', file, bytes, pageCount: document.getPageCount() });
    } catch (error) {
      setState({ kind: 'error', title: 'That PDF cannot be opened', message: explainPdfError(error) });
    }
  };

  const reset = () => setState({ kind: 'empty' });

  return { state, load, reset };
}
