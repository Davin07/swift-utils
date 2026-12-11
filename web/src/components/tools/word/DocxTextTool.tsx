import { useState } from 'react';
import { ErrorNote } from '../../ErrorNote';
import { Workbench } from '../../Workbench';
import { formatBytes } from '../../../lib/bytes';
import { isEmptyDocument } from '../../../lib/docx/blocks';
import { blocksToHtmlDocument, blocksToMarkdown, blocksToText } from '../../../lib/docx/render';
import { readDocx } from '../../../lib/docx/read';
import { stemOf } from '../../../lib/filename';
import { validateDocxFile } from '../../../lib/pdf/validate';
import { ConvertedOutput, DocxDropZone } from './WordToolParts';
import { errorMessage } from '../useImageSource';

export type DocxTarget = 'html' | 'markdown' | 'text';

const TARGETS: Record<
  DocxTarget,
  { extension: string; mime: string; label: string; suffix: string; limit: string }
> = {
  html: {
    extension: 'html',
    mime: 'text/html',
    label: 'HTML source',
    suffix: 'html',
    limit:
      'Headings, paragraphs, lists, bold and italic, links and tables are read. Images, columns, footnotes, comments, tracked changes and exact fonts are not reproduced.',
  },
  markdown: {
    extension: 'md',
    mime: 'text/markdown',
    label: 'Markdown',
    suffix: 'markdown',
    limit:
      'Headings, paragraphs, lists, bold and italic, links and tables become Markdown. Images, columns, footnotes and tracked changes are dropped.',
  },
  text: {
    extension: 'txt',
    mime: 'text/plain',
    label: 'Plain text',
    suffix: 'txt',
    limit:
      'Text arrives in reading order; headings and emphasis lose their formatting. Tables keep cells on one tab-separated line.',
  },
};

type Converted = { value: string };

export function DocxTextTool({ target }: { target: DocxTarget }) {
  const config = TARGETS[target];
  const [file, setFile] = useState<File | null>(null);
  const [converted, setConverted] = useState<Converted | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const convert = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    setFile(next);
    setConverted(null);
    setError(null);
    setBusy(true);

    try {
      const bytes = new Uint8Array(await next.arrayBuffer());
      const verdict = validateDocxFile(next, bytes);
      if (!verdict.ok) {
        setError(verdict.message);
        return;
      }

      const painted = Promise.withResolvers<void>();
      requestAnimationFrame(() => painted.resolve());
      await painted.promise;
      const parsed = readDocx(bytes);
      if (isEmptyDocument(parsed.document.blocks)) {
        setError('That document has no readable headings, paragraphs or lists.');
        return;
      }

      const value =
        target === 'html'
          ? blocksToHtmlDocument(parsed.document.blocks, stemOf(next.name))
          : target === 'markdown'
            ? blocksToMarkdown(parsed.document.blocks)
            : blocksToText(parsed.document.blocks);

      setConverted({ value });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setFile(null);
    setConverted(null);
    setError(null);
  };

  return (
    <Workbench
      stageLabel="Converted document"
      controls={
        <>
          <p className="note">{config.limit}</p>
          <p className="note">
            PDF to Word and layout-faithful Word to PDF need a full office layout engine such as LibreOffice. They are not built here and
            are not offered, rather than shipped broken.
          </p>
          {error ? <ErrorNote title="The document was not converted" message={error} /> : null}
          {file ? (
            <button type="button" className="btn btn-secondary" onClick={reset} disabled={busy}>
              Choose another document
            </button>
          ) : null}
        </>
      }
    >
      {!file ? (
        <DocxDropZone onFiles={(files) => void convert(files)} disabled={busy} />
      ) : (
        <>
          <div className="totals">
            <span>{file.name}</span>
            <span>
              Source <span className="mono">{formatBytes(file.size)}</span>
            </span>
            {converted ? (
              <span>
                Output <span className="mono">{formatBytes(new TextEncoder().encode(converted.value).length)}</span>
              </span>
            ) : null}
          </div>
        </>
      )}

      {busy ? (
        <p className="note" role="status">
          Reading {file?.name ?? 'the document'}…
        </p>
      ) : null}

      {converted && file ? (
        <ConvertedOutput
          value={converted.value}
          filename={`${stemOf(file.name)}.${config.extension}`}
          mime={config.mime}
          label={config.label}
        />
      ) : null}

      {!converted && file && !busy && !error ? (
        <p className="note">The converted text appears here.</p>
      ) : null}
    </Workbench>
  );
}

export default DocxTextTool;
