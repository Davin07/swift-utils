/**
 * The two PDF libraries are deliberately loaded on demand: the hub and every
 * other tool island stay exactly as heavy as they were before this wave.
 */
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type * as PdfLib from 'pdf-lib';
import type * as PdfJs from 'pdfjs-dist';

type PdfLibModule = typeof PdfLib;
type PdfJsModule = typeof PdfJs;

let pdfLibPromise: Promise<PdfLibModule> | null = null;
let pdfJsPromise: Promise<PdfJsModule> | null = null;

export function loadPdfLib(): Promise<PdfLibModule> {
  pdfLibPromise ??= import('pdf-lib');
  return pdfLibPromise;
}

export async function loadPdfJs(): Promise<PdfJsModule> {
  pdfJsPromise ??= import('pdfjs-dist');
  const pdfjs = await pdfJsPromise;
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  return pdfjs;
}

/**
 * pdf.js takes ownership of the buffer it is handed, so every call gets its
 * own copy; the tool keeps the original bytes for pdf-lib.
 */
export async function openPdfJsDocument(bytes: Uint8Array) {
  const pdfjs = await loadPdfJs();
  return pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
}
