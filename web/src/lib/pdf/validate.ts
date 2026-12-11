import { formatBytes } from '../bytes';
import { MAX_FILE_BYTES } from '../validate';

export type PdfMeta = { name: string; type?: string; size: number };

export const MAX_PDF_BYTES = MAX_FILE_BYTES;
export const MAX_PDF_TOTAL_BYTES = 120 * 1024 * 1024;
export const MAX_PDF_FILES = 24;
export const MAX_DOCX_BYTES = MAX_FILE_BYTES;
export const MAX_TEXT_BYTES = 2 * 1024 * 1024;

function extensionOf(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? name;
  const dot = base.lastIndexOf('.');
  return dot >= 0 ? base.slice(dot + 1).toLowerCase() : '';
}

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((value, index) => bytes[index] === value);
}

export type BinaryVerdict =
  | { ok: true }
  | { ok: false; message: string };

export function validatePdfFile(file: PdfMeta, bytes: Uint8Array): BinaryVerdict {
  if (file.size > MAX_PDF_BYTES) {
    return {
      ok: false,
      message: `That file is ${formatBytes(file.size)}. The PDF limit is ${formatBytes(MAX_PDF_BYTES)}.`,
    };
  }
  const looksPdf = extensionOf(file.name) === 'pdf' || file.type === 'application/pdf';
  if (!looksPdf) return { ok: false, message: 'That file is not a PDF. Drop a .pdf file.' };
  if (!startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return { ok: false, message: 'That file does not start with a PDF header. It may be damaged or renamed.' };
  }
  return { ok: true };
}

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export function validateDocxFile(file: PdfMeta, bytes: Uint8Array): BinaryVerdict {
  if (file.size > MAX_DOCX_BYTES) {
    return {
      ok: false,
      message: `That file is ${formatBytes(file.size)}. The DOCX limit is ${formatBytes(MAX_DOCX_BYTES)}.`,
    };
  }
  if (extensionOf(file.name) === 'doc' || file.type === 'application/msword') {
    return { ok: false, message: 'That is a legacy .doc file. Save it as .docx in Word first.' };
  }
  if (extensionOf(file.name) !== 'docx' && file.type !== DOCX_MIME) {
    return { ok: false, message: 'That file is not a .docx document. Drop a Word file saved as .docx.' };
  }
  if (!startsWith(bytes, [0x50, 0x4b])) {
    return { ok: false, message: 'That .docx does not open as a ZIP package. It may be damaged or renamed.' };
  }
  return { ok: true };
}

export function validateTextInput(text: string): { ok: true } | { ok: false; message: string } {
  const bytes = new TextEncoder().encode(text).byteLength;
  if (text.trim().length === 0) return { ok: false, message: 'The input is empty. Paste some HTML or Markdown first.' };
  if (bytes > MAX_TEXT_BYTES) {
    return { ok: false, message: `The input is ${formatBytes(bytes)}. The limit is ${formatBytes(MAX_TEXT_BYTES)}.` };
  }
  return { ok: true };
}

/** Passwords and corruption surface as library messages; say what to do instead. */
export function explainPdfError(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Unknown error.';
  if (/encrypt|password/i.test(message)) {
    return 'That PDF is password-protected. Open it, save an unlocked copy, and try again.';
  }
  if (/header|invalid pdf structure|missing pdf/i.test(message)) {
    return 'That PDF could not be read. It may be damaged or made with an unsupported producer.';
  }
  return message;
}
