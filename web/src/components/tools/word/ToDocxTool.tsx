import { useRef, useState } from 'react';
import { ControlRow } from '../../ControlRow';
import { DownloadButton } from '../../DownloadButton';
import { ErrorNote } from '../../ErrorNote';
import { Workbench } from '../../Workbench';
import { formatBytes } from '../../../lib/bytes';
import { countWords, isEmptyDocument } from '../../../lib/docx/blocks';
import { htmlToBlocks } from '../../../lib/docx/html';
import { markdownToBlocks } from '../../../lib/docx/markdown';
import { docxBytes, DOCX_MIME } from '../../../lib/docx/write';
import { stemOf } from '../../../lib/filename';
import { validateTextInput } from '../../../lib/pdf/validate';
import { errorMessage } from '../useImageSource';

type SourceMode = 'html' | 'markdown';

const SAMPLE_HTML = `<h1>Project notes</h1>
<p>Everything below was typed into the <strong>HTML</strong> box and becomes a Word document.</p>
<ul>
  <li>Heading, paragraph and list</li>
  <li><em>Emphasis</em> and <a href="https://example.com">a link</a></li>
</ul>
<table>
  <tr><th>Item</th><th>Count</th></tr>
  <tr><td>Pages</td><td>3</td></tr>
</table>`;

const SAMPLE_MARKDOWN = `# Project notes

Everything below was typed into the **Markdown** box and becomes a Word document.

- Heading, paragraph and list
- *Emphasis* and [a link](https://example.com)

| Item | Count |
| --- | --- |
| Pages | 3 |`;

export function ToDocxTool() {
  const [mode, setMode] = useState<SourceMode>('html');
  const [text, setText] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [result, setResult] = useState<{ bytes: Uint8Array; filename: string; words: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const switchMode = (next: SourceMode) => {
    setMode(next);
    setResult(null);
    setError(null);
  };

  const loadSourceFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setError(null);
    setResult(null);
    try {
      const content = await file.text();
      const lower = file.name.toLowerCase();
      setText(content);
      setSourceName(file.name);
      setMode(lower.endsWith('.md') || lower.endsWith('.markdown') ? 'markdown' : 'html');
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const convert = async () => {
    if (busy) return;
    setError(null);
    setResult(null);
    const verdict = validateTextInput(text);
    if (!verdict.ok) {
      setError(verdict.message);
      return;
    }

    setBusy(true);
    try {
      const blocks = mode === 'html' ? htmlToBlocks(text) : markdownToBlocks(text);
      if (isEmptyDocument(blocks)) {
        setError('No headings, paragraphs, lists or tables were found in that text.');
        return;
      }
      const bytes = docxBytes(blocks);
      const stem = sourceName ? stemOf(sourceName) : 'document';
      setResult({ bytes, filename: `${stem}.docx`, words: countWords(blocks) });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const placeholder = mode === 'html' ? SAMPLE_HTML : SAMPLE_MARKDOWN;

  return (
    <Workbench
      stageLabel="Document source"
      controls={
        <>
          <ControlRow label="Source" hint="The mode decides how the text is read; it does not change the output.">
            <div className="segmented" role="group" aria-label="Source format">
              <button type="button" aria-pressed={mode === 'html'} onClick={() => switchMode('html')}>
                HTML
              </button>
              <button type="button" aria-pressed={mode === 'markdown'} onClick={() => switchMode('markdown')}>
                Markdown
              </button>
            </div>
          </ControlRow>

          <div className="control-group">
            <label className="control-label" htmlFor="to-docx-source">
              {mode === 'html' ? 'HTML' : 'Markdown'}
            </label>
            <textarea
              id="to-docx-source"
              className="docx-output"
              value={text}
              placeholder={placeholder}
              spellCheck={false}
              onChange={(event) => {
                setText(event.target.value);
                setSourceName('');
                setResult(null);
              }}
            />
          </div>

          <div className="control-group">
            <button type="button" className="btn btn-secondary btn-small" onClick={() => fileRef.current?.click()}>
              Load an .html or .md file
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".html,.htm,.md,.markdown,.txt,text/html,text/markdown,text/plain"
              className="sr-only"
              aria-label="Load an HTML or Markdown file"
              onChange={(event) => void loadSourceFile(event.target.files)}
            />
          </div>

          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void convert()}>
            {busy ? 'Building…' : 'Build .docx'}
          </button>
          <DownloadButton
            blob={result?.bytes ?? null}
            filename={result?.filename ?? 'document.docx'}
            label="Download DOCX"
            mime={DOCX_MIME}
            disabled={busy}
            variant="secondary"
          />
          {error ? <ErrorNote title="The document was not built" message={error} /> : null}
          <p className="note">
            Headings, paragraphs, lists, links, tables and fenced code become native Word structures. CSS, scripts,
            images and complex layout are dropped.
          </p>
          <p className="note">
            The package is written here, with no office suite and no server. Layout-faithful Word to PDF needs LibreOffice and is not offered
            because it needs one.
          </p>
        </>
      }
    >
      {result ? (
        <>
          <div className="receipt">
            <div className="receipt-cell">
              <div className="receipt-label">File</div>
              <div className="receipt-name">{result.filename}</div>
            </div>
            <div className="receipt-cell">
              <div className="receipt-label">Words in</div>
              <div className="receipt-value">{result.words}</div>
            </div>
            <div className="receipt-cell">
              <div className="receipt-label">Result</div>
              <div className="receipt-value">{formatBytes(result.bytes.length)}</div>
            </div>
            <div className="receipt-cell">
              <div className="receipt-label">Format</div>
              <div className="receipt-value">DOCX</div>
            </div>
          </div>
          <p className="note" role="status">
            Built {result.filename} with the text above. It can be opened in Word, Pages or LibreOffice.
          </p>
        </>
      ) : (
        <p className="note">
          Paste HTML or Markdown, load a file, or use the placeholder as a starting point. The .docx appears here after
          the build.
        </p>
      )}
    </Workbench>
  );
}

export default ToDocxTool;
