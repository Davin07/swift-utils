import 'katex/dist/katex.min.css';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { compileLatex, TEMPLATES, type LatexCompileResult } from '../../../lib/latex';

const SOURCE_KEY = 'swiftutils:latex:source';
const TEMPLATE_KEY = 'swiftutils:latex:template';
const MAX_IMPORT_BYTES = 1024 * 1024;
const LINE_HEIGHT = 22.3;

type Compiled = { result: LatexCompileResult; ms: number };
type Selection = { start: number; end: number };
type MobilePane = 'source' | 'preview';
type PreviewView = 'rendered' | 'outline';

const initialSource = TEMPLATES[0]?.source ?? '';
const initialTemplateId = TEMPLATES[0]?.id ?? '';

function fallbackResult(message: string): LatexCompileResult {
  return {
    html: '',
    headings: [],
    diagnostics: [{ severity: 'error', line: 1, message }],
    stats: { words: 0, chars: 0, lines: 1, math: 0 },
    meta: { title: '', author: '', date: '', documentClass: '' },
  };
}

function compileRaw(source: string): LatexCompileResult {
  try {
    return compileLatex(source);
  } catch {
    return fallbackResult('Compilation failed');
  }
}

function compileTimed(source: string): Compiled {
  try {
    const now = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
    const start = now();
    const result = compileLatex(source);
    return { result, ms: Math.max(0, Math.round(now() - start)) };
  } catch {
    return { result: fallbackResult('Compilation failed'), ms: 0 };
  }
}

function offsetForLine(source: string, line: number): number {
  const lines = source.split('\n');
  const target = Math.max(1, Math.min(line, lines.length));
  let offset = 0;
  for (let i = 0; i < target - 1; i += 1) offset += (lines[i]?.length ?? 0) + 1;
  return Math.min(offset, source.length);
}

function cursorForOffset(source: string, offset: number): { line: number; column: number } {
  const before = source.slice(0, Math.max(0, Math.min(offset, source.length)));
  const parts = before.split('\n');
  return { line: parts.length, column: (parts[parts.length - 1]?.length ?? 0) + 1 };
}

function storageGet(key: string): string | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string): boolean {
  try {
    if (typeof window === 'undefined') return false;
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

type Snippet = { text: string; selectStart: number; selectEnd: number; block?: boolean };

function wrapSnippet(command: string, selected: string, fallback: string): Snippet {
  const inner = selected || fallback;
  const prefix = `${command}{`;
  return {
    text: `${prefix}${inner}}`,
    selectStart: prefix.length,
    selectEnd: prefix.length + inner.length,
  };
}

function buildSnippet(kind: string, selected: string): Snippet {
  switch (kind) {
    case 'bold':
      return wrapSnippet('\\textbf', selected, 'bold text');
    case 'italic':
      return wrapSnippet('\\textit', selected, 'italic text');
    case 'section': {
      const inner = selected || 'Section title';
      const text = `\\section{${inner}}\n\n`;
      const start = '\\section{'.length;
      return { text, selectStart: start, selectEnd: start + inner.length, block: true };
    }
    case 'subsection': {
      const inner = selected || 'Subsection title';
      const text = `\\subsection{${inner}}\n\n`;
      const start = '\\subsection{'.length;
      return { text, selectStart: start, selectEnd: start + inner.length, block: true };
    }
    case 'inline-math': {
      const inner = selected || 'x^2 + y^2 = z^2';
      return { text: `$${inner}$`, selectStart: 1, selectEnd: 1 + inner.length };
    }
    case 'display-math': {
      const inner = selected || 'E = mc^2';
      const text = `\\[\n${inner}\n\\]\n`;
      return { text, selectStart: 3, selectEnd: 3 + inner.length, block: true };
    }
    case 'bullet-list': {
      const placeholder = selected || 'First point';
      const text = `\\begin{itemize}\n\\item ${placeholder}\n\\item Second point\n\\end{itemize}\n`;
      const start = text.indexOf(placeholder);
      return { text, selectStart: start, selectEnd: start + placeholder.length, block: true };
    }
    case 'numbered-list': {
      const placeholder = selected || 'First step';
      const text = `\\begin{enumerate}\n\\item ${placeholder}\n\\item Second step\n\\end{enumerate}\n`;
      const start = text.indexOf(placeholder);
      return { text, selectStart: start, selectEnd: start + placeholder.length, block: true };
    }
    case 'table': {
      const text =
        '\\begin{table}\n' +
        '\\caption{Results}\n' +
        '\\label{tab:results}\n' +
        '\\begin{tabular}{lcr}\n' +
        '\\toprule\n' +
        'Item & Value & Unit \\\\\n' +
        '\\midrule\n' +
        'Alpha & 42 & kg \\\\\n' +
        'Beta & 7 & m \\\\\n' +
        '\\bottomrule\n' +
        '\\end{tabular}\n' +
        '\\end{table}\n';
      const placeholder = 'Results';
      const start = text.indexOf(placeholder);
      return { text, selectStart: start, selectEnd: start + placeholder.length, block: true };
    }
    case 'code': {
      const placeholder = selected || 'code here';
      const text = `\\begin{verbatim}\n${placeholder}\n\\end{verbatim}\n`;
      const start = text.indexOf(placeholder);
      return { text, selectStart: start, selectEnd: start + placeholder.length, block: true };
    }
    default:
      return { text: selected, selectStart: 0, selectEnd: selected.length };
  }
}

const SNIPPETS: { id: string; label: string; hint?: string }[] = [
  { id: 'bold', label: 'Bold' },
  { id: 'italic', label: 'Italic' },
  { id: 'section', label: 'Section' },
  { id: 'subsection', label: 'Subsection' },
  { id: 'inline-math', label: 'Inline math' },
  { id: 'display-math', label: 'Display math' },
  { id: 'bullet-list', label: 'Bullet list' },
  { id: 'numbered-list', label: 'Numbered list' },
  { id: 'table', label: 'Table' },
  { id: 'code', label: 'Code' },
];

export default function LatexEditor() {
  const [source, setSource] = useState(initialSource);
  const [compiled, setCompiled] = useState<Compiled>(() => ({ result: compileRaw(initialSource), ms: 0 }));
  const [templateId, setTemplateId] = useState(initialTemplateId);
  const [mobilePane, setMobilePane] = useState<MobilePane>('source');
  const [previewView, setPreviewView] = useState<PreviewView>('rendered');
  const [zoom, setZoom] = useState(100);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [saveMessage, setSaveMessage] = useState('Saved locally');
  const [notice, setNotice] = useState('');
  const [importError, setImportError] = useState('');
  const [hydrated, setHydrated] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const pendingSelectionRef = useRef<Selection | null>(null);

  const result = compiled.result;
  const errorCount = result.diagnostics.filter((d) => d.severity === 'error').length;
  const lineCount = Math.max(1, source.split('\n').length);
  const gutterText = Array.from({ length: lineCount }, (_, i) => String(i + 1)).join('\n');

  const restoreSelection = () => {
    const pending = pendingSelectionRef.current;
    const ta = textareaRef.current;
    if (!pending || !ta) return;
    pendingSelectionRef.current = null;
    ta.focus();
    try {
      ta.setSelectionRange(pending.start, pending.end);
    } catch {
      /* selection APIs are unavailable in some embedded contexts */
    }
    setCursor(cursorForOffset(ta.value, ta.selectionStart ?? pending.start));
    if (gutterRef.current) gutterRef.current.scrollTop = ta.scrollTop;
  };

  const applySource = (next: string, selection?: Selection) => {
    if (selection) pendingSelectionRef.current = selection;
    setCompiled(compileTimed(next));
    setSource(next);
  };

  useEffect(() => {
    const saved = storageGet(SOURCE_KEY);
    if (saved !== null && saved.length > 0) {
      if (saved !== initialSource) applySource(saved);
      else setCompiled(compileTimed(saved));
      const savedTemplate = storageGet(TEMPLATE_KEY);
      if (savedTemplate && TEMPLATES.some((t) => t.id === savedTemplate)) setTemplateId(savedTemplate);
    } else {
      setCompiled(compileTimed(initialSource));
      const savedTemplate = storageGet(TEMPLATE_KEY);
      if (savedTemplate && TEMPLATES.some((t) => t.id === savedTemplate)) {
        const match = TEMPLATES.find((t) => t.id === savedTemplate);
        if (match && match.source !== initialSource) {
          setTemplateId(match.id);
          applySource(match.source);
        }
      }
    }
    setHydrated(true);
    // Mount-only: load the autosaved source (which wins over the template).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const ok = storageSet(SOURCE_KEY, source);
    if (ok) storageSet(TEMPLATE_KEY, templateId);
    setSaveMessage(ok ? 'Saved locally' : 'Local save unavailable');
  }, [source, templateId, hydrated]);

  useEffect(() => {
    restoreSelection();
  }, [source, mobilePane]);

  const updateCursor = (ta: HTMLTextAreaElement) => {
    setCursor(cursorForOffset(ta.value, ta.selectionStart ?? 0));
  };

  const insertAtSelection = (text: string, relStart: number, relEnd: number, block = false) => {
    const ta = textareaRef.current;
    const start = ta?.selectionStart ?? source.length;
    const end = ta?.selectionEnd ?? start;
    const needsLeadingBreak = block && start > 0 && source[start - 1] !== '\n';
    const prefix = needsLeadingBreak ? '\n' : '';
    const shift = prefix.length;
    const next = source.slice(0, start) + prefix + text + source.slice(end);
    applySource(next, { start: start + shift + relStart, end: start + shift + relEnd });
    requestAnimationFrame(() => restoreSelection());
  };

  const insertSnippet = (kind: string) => {
    const ta = textareaRef.current;
    const start = ta?.selectionStart ?? source.length;
    const end = ta?.selectionEnd ?? start;
    const selected = source.slice(start, end);
    const snippet = buildSnippet(kind, selected);
    insertAtSelection(snippet.text, snippet.selectStart, snippet.selectEnd, snippet.block);
  };

  const wrapSelection = (kind: 'bold' | 'italic') => {
    const ta = textareaRef.current;
    const start = ta?.selectionStart ?? source.length;
    const end = ta?.selectionEnd ?? start;
    const selected = source.slice(start, end);
    const snippet = buildSnippet(kind, selected);
    insertAtSelection(snippet.text, snippet.selectStart, snippet.selectEnd, false);
  };

  const downloadTex = () => {
    if (typeof window === 'undefined') return;
    const slug =
      result.meta.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) || 'document';
    const blob = new Blob([source], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${slug}.tex`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const copySource = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(source);
        setNotice('Source copied to clipboard');
        return;
      }
      throw new Error('Clipboard API unavailable');
    } catch {
      setNotice('Copy failed — select the source and copy it manually');
    }
  };

  const handleImport = async (file: File | undefined) => {
    setImportError('');
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setImportError(`“${file.name}” is larger than 1 MB and was not imported. Choose a smaller .tex file.`);
      return;
    }
    try {
      const text = await file.text();
      applySource(text);
      setNotice(`Imported ${file.name}`);
      setMobilePane('source');
    } catch {
      setImportError(`Could not read “${file.name}”. Import a plain-text .tex file.`);
    }
  };

  const jumpToLine = (line: number) => {
    const offset = offsetForLine(source, line);
    pendingSelectionRef.current = { start: offset, end: offset };
    setMobilePane('source');
    requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      ta.focus();
      try {
        ta.setSelectionRange(offset, offset);
      } catch {
        /* ignore */
      }
      ta.scrollTop = Math.max(0, (line - 1) * LINE_HEIGHT - LINE_HEIGHT * 2);
      if (gutterRef.current) gutterRef.current.scrollTop = ta.scrollTop;
      setCursor(cursorForOffset(ta.value, offset));
      pendingSelectionRef.current = null;
    });
  };

  const handleTextareaChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    applySource(e.target.value);
    updateCursor(e.target);
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      insertAtSelection('  ', 2, 2, false);
      return;
    }
    if (mod && (e.key === 'b' || e.key === 'B')) {
      e.preventDefault();
      wrapSelection('bold');
      return;
    }
    if (mod && (e.key === 'i' || e.key === 'I')) {
      e.preventDefault();
      wrapSelection('italic');
      return;
    }
    if (mod && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      downloadTex();
    }
  };

  const handleTemplateChange = (id: string) => {
    const template = TEMPLATES.find((t) => t.id === id);
    setTemplateId(id);
    if (template) applySource(template.source);
  };

  const clampZoom = (value: number) => Math.max(50, Math.min(200, value));

  return (
    <section className="latex-editor" data-latex-editor data-mobile-pane={mobilePane}>
      <header className="latex-topbar">
        <div className="latex-template-group">
          <label htmlFor="latex-template">Template</label>
          <select
            id="latex-template"
            className="select latex-template-select"
            aria-label="Template"
            value={templateId}
            onChange={(e) => handleTemplateChange(e.target.value)}
          >
            {TEMPLATES.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
              </option>
            ))}
          </select>
        </div>

        <p className="latex-status mono" data-testid="latex-status" role="status">
          {`Compiled · ${compiled.ms} ms · ${errorCount} ${errorCount === 1 ? 'error' : 'errors'}`}
        </p>

        <p className="latex-stats mono" aria-label="Document statistics">
          <span>{result.stats.words} words</span>
          <span>{result.stats.chars} chars</span>
          <span>{result.stats.lines} lines</span>
          <span>{result.stats.math} math</span>
        </p>

        <div className="latex-actions">
          <button type="button" className="btn btn-primary btn-small" onClick={() => window.print()}>
            Save as PDF
          </button>
          <button type="button" className="btn btn-secondary btn-small" onClick={downloadTex}>
            Download .tex
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-small"
            onClick={() => fileRef.current?.click()}
          >
            Import .tex
          </button>
          <input
            ref={fileRef}
            className="latex-file-input"
            type="file"
            accept=".tex,.latex,.txt,text/plain"
            aria-label="Import .tex file"
            hidden
            onChange={(e) => {
              void handleImport(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button type="button" className="btn btn-secondary btn-small" onClick={() => void copySource()}>
            Copy source
          </button>
        </div>

        {importError ? (
          <p className="latex-alert" role="alert">
            {importError}
          </p>
        ) : null}
        {notice ? (
          <p className="latex-notice" role="status" aria-live="polite">
            {notice}
          </p>
        ) : null}
      </header>

      <div className="latex-pane-toggles segmented" role="group" aria-label="Editor panes">
        <button
          type="button"
          className="latex-pane-toggle"
          aria-pressed={mobilePane === 'source'}
          onClick={() => setMobilePane('source')}
        >
          Source
        </button>
        <button
          type="button"
          className="latex-pane-toggle"
          aria-pressed={mobilePane === 'preview'}
          onClick={() => setMobilePane('preview')}
        >
          Preview
        </button>
      </div>

      <div className="latex-panes">
        <section className="latex-source-panel" aria-label="LaTeX source editor">
          <div className="latex-panel-head">
            <span className="latex-panel-title">Source</span>
            <span className="latex-save mono">{saveMessage}</span>
          </div>

          <div className="latex-snippets" role="toolbar" aria-label="Insert snippet">
            {SNIPPETS.map((snippet) => (
              <button
                key={snippet.id}
                type="button"
                className="latex-snippet-btn"
                onClick={() => insertSnippet(snippet.id)}
                title={
                  snippet.id === 'bold'
                    ? 'Bold (Ctrl/Cmd+B)'
                    : snippet.id === 'italic'
                      ? 'Italic (Ctrl/Cmd+I)'
                      : `Insert ${snippet.label.toLowerCase()}`
                }
              >
                {snippet.label}
              </button>
            ))}
          </div>

          <div className="latex-editor-surface">
            <div ref={gutterRef} className="latex-gutter" aria-hidden="true">
              <pre>{gutterText}</pre>
            </div>
            <textarea
              ref={textareaRef}
              id="latex-source"
              className="latex-source"
              aria-label="LaTeX source"
              value={source}
              spellCheck={false}
              onChange={handleTextareaChange}
              onKeyDown={handleKeyDown}
              onKeyUp={(e) => updateCursor(e.currentTarget)}
              onClick={(e) => updateCursor(e.currentTarget)}
              onScroll={(e) => {
                if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop;
              }}
              placeholder="Write LaTeX here…"
            />
          </div>

          <div className="latex-diagnostics" aria-label="Diagnostics">
            {result.diagnostics.length === 0 ? (
              <p className="latex-no-problems">No problems</p>
            ) : (
              result.diagnostics.map((diagnostic, index) => (
                <button
                  key={`${diagnostic.line}-${index}`}
                  type="button"
                  className={`latex-diagnostic is-${diagnostic.severity}`}
                  data-severity={diagnostic.severity}
                  onClick={() => jumpToLine(diagnostic.line)}
                >
                  {`Line ${diagnostic.line} · ${diagnostic.message}`}
                </button>
              ))
            )}
          </div>

          <p className="latex-source-foot mono" aria-live="off">
            <span>
              Ln {cursor.line}, Col {cursor.column}
            </span>
            <span>Tab · Ctrl/⌘ B I S</span>
          </p>
        </section>

        <section className="latex-preview-panel" aria-label="Preview">
          <div className="latex-preview-head">
            <div className="latex-preview-tabs segmented" role="group" aria-label="Preview view">
              <button
                type="button"
                aria-pressed={previewView === 'rendered'}
                onClick={() => setPreviewView('rendered')}
              >
                Rendered
              </button>
              <button
                type="button"
                aria-pressed={previewView === 'outline'}
                onClick={() => setPreviewView('outline')}
              >
                Outline
              </button>
            </div>
            <div className="latex-zoom" role="group" aria-label="Preview zoom">
              <button
                type="button"
                className="latex-zoom-btn"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => clampZoom(z - 10))}
              >
                −
              </button>
              <button
                type="button"
                className="latex-zoom-reset mono"
                aria-label="Reset zoom to 100%"
                onClick={() => setZoom(100)}
              >
                {`${zoom}%`}
              </button>
              <button
                type="button"
                className="latex-zoom-btn"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => clampZoom(z + 10))}
              >
                +
              </button>
            </div>
          </div>

          {previewView === 'rendered' ? (
            <div className="latex-preview-body" aria-label="Rendered preview">
              <article
                className="latex-paper"
                style={{ '--latex-zoom': String(zoom / 100) } as CSSProperties}
                dangerouslySetInnerHTML={{ __html: result.html }}
              />
            </div>
          ) : (
            <div className="latex-outline" aria-label="Document outline">
              {result.headings.length === 0 ? (
                <p className="latex-outline-empty">No headings yet. Add a section to build the outline.</p>
              ) : (
                <ul className="latex-outline-list">
                  {result.headings.map((heading, index) => (
                    <li key={`${heading.line}-${index}`}>
                      <button
                        type="button"
                        className={`latex-outline-item latex-outline-level-${heading.level}`}
                        data-level={heading.level}
                        style={{ paddingLeft: `${12 + (heading.level - 1) * 18}px` }}
                        onClick={() => jumpToLine(heading.line)}
                      >
                        <span className="latex-outline-title">{heading.title}</span>
                        <span className="latex-outline-line mono">Line {heading.line}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>

      <div className="latex-print" aria-hidden="true" dangerouslySetInnerHTML={{ __html: result.html }} />
    </section>
  );
}
