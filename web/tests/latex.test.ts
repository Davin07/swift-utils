import { describe, expect, it } from 'vitest';
import { compileLatex, TEMPLATES } from '../src/lib/latex';

const doc = (body: string, preamble = '') =>
  [
    '\\documentclass{article}',
    preamble,
    '\\begin{document}',
    body,
    '\\end{document}',
  ]
    .filter((l) => l !== '')
    .join('\n');

describe('metadata and title block', () => {
  const src = [
    '\\documentclass[11pt]{article}',
    '\\usepackage{amsmath}',
    '\\title{On Widgets}',
    '\\author{Jane Doe}',
    '\\date{1 January 2026}',
    '\\begin{document}',
    '\\maketitle',
    'Hello world.',
    '\\end{document}',
  ].join('\n');
  const r = compileLatex(src);

  it('extracts metadata', () => {
    expect(r.meta).toEqual({
      title: 'On Widgets',
      author: 'Jane Doe',
      date: '1 January 2026',
      documentClass: 'article',
    });
  });

  it('renders the title block', () => {
    expect(r.html).toContain('<header class="latex-title-block">');
    expect(r.html).toContain('<h1 class="latex-title">On Widgets</h1>');
    expect(r.html).toContain('<p class="latex-author">Jane Doe</p>');
    expect(r.html).toContain('<p class="latex-date">1 January 2026</p>');
  });

  it('has no diagnostics for a clean preamble', () => {
    expect(r.diagnostics).toEqual([]);
  });
});

describe('sections and outline', () => {
  const src = [
    '\\documentclass{article}',
    '\\begin{document}',
    '\\section{First}',
    'Body text.',
    '\\subsection{Sub Part}',
    'More text.',
    '\\subsubsection*{Deep}',
    'Even more.',
    '\\end{document}',
  ].join('\n');

  it('records headings with 1-based source lines', () => {
    const r = compileLatex(src);
    expect(r.headings).toEqual([
      { level: 1, title: 'First', line: 3 },
      { level: 2, title: 'Sub Part', line: 5 },
      { level: 3, title: 'Deep', line: 7 },
    ]);
  });

  it('renders heading tags with contract classes', () => {
    const r = compileLatex(src);
    expect(r.html).toContain('<h2 class="latex-section">First</h2>');
    expect(r.html).toContain('<h3 class="latex-subsection">Sub Part</h3>');
    expect(r.html).toContain('<h4 class="latex-subsubsection">Deep</h4>');
  });
});

describe('math', () => {
  it('renders inline and display math through KaTeX', () => {
    const r = compileLatex(
      doc('Inline $x^2 + 1$ here.\n\n\\[ e^{i\\pi} + 1 = 0. \\]\n\n$$y = mx + c$$'),
    );
    expect(r.html).toContain('latex-math');
    expect(r.html).toContain('katex');
    expect(r.html).toContain('latex-math-display');
    expect(r.stats.math).toBe(3);
    expect(r.diagnostics).toEqual([]);
  });

  it('renders align environments', () => {
    const r = compileLatex(
      doc('\\begin{align*}\na &= b + c \\\\\nd &= e + f\n\\end{align*}'),
    );
    expect(r.html).toContain('latex-math-display');
    expect(r.stats.math).toBe(1);
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('reports invalid math and keeps rendering the rest', () => {
    const r = compileLatex(doc('Before $\\frac{1}$ after this sentence.'));
    expect(r.html).toContain('latex-math-error');
    expect(r.html).toContain('after this sentence');
    const err = r.diagnostics.find((d) => d.severity === 'error' && /math/i.test(d.message));
    expect(err).toBeDefined();
    expect(err?.line).toBe(3);
  });
});

describe('text escapes, quotes, and safety', () => {
  it('renders escaped special characters', () => {
    const r = compileLatex(doc('50\\% off \\& A\\_B \\#tag \\$5 \\{x\\} done.'));
    expect(r.html).toContain('50% off');
    expect(r.html).toContain('&amp;');
    expect(r.html).toContain('A_B');
    expect(r.html).toContain('#tag');
    expect(r.html).toContain('$5');
    expect(r.diagnostics).toEqual([]);
  });

  it('escapes raw HTML and scripts (XSS)', () => {
    const r = compileLatex(doc('Text <script>alert(1)</script> and <img src=x onerror=alert(1)> end.'));
    expect(r.html).not.toContain('<script>');
    expect(r.html).toContain('&lt;script&gt;');
    expect(r.html).not.toContain('onerror=alert(1)>');
    expect(r.html).toContain('&lt;img');
  });

  it('converts TeX quotes and dashes', () => {
    const r = compileLatex(doc("``hello'' -- wide --- gaps."));
    expect(r.html).toContain('“hello”');
    expect(r.html).toContain('–');
    expect(r.html).toContain('—');
  });

  it('strips comments to end of line', () => {
    const r = compileLatex(doc('Hello % a secret comment\nworld.'));
    expect(r.html).toContain('Hello world.');
    expect(r.html).not.toContain('secret');
  });

  it('splits paragraphs on blank lines', () => {
    const r = compileLatex(doc('First para.\n\nSecond para.'));
    expect(r.html).toContain('<p>First para.</p>');
    expect(r.html).toContain('<p>Second para.</p>');
  });
});

describe('lists, tables, links, footnotes', () => {
  it('renders itemize and enumerate', () => {
    const r = compileLatex(
      doc(
        '\\begin{itemize}\n\\item Apples\n\\item Pears\n\\end{itemize}\n\n' +
          '\\begin{enumerate}\n\\item One\n\\item Two\n\\end{enumerate}',
      ),
    );
    expect(r.html).toContain('<ul>');
    expect(r.html).toContain('<li>Apples</li>');
    expect(r.html).toContain('<ol>');
    expect(r.html).toContain('<li>Two</li>');
    expect(r.diagnostics).toEqual([]);
  });

  it('renders description list labels', () => {
    const r = compileLatex(doc('\\begin{description}\n\\item[Term] Its definition.\n\\end{description}'));
    expect(r.html).toContain('<dl>');
    expect(r.html).toContain('<dt>Term</dt>');
    expect(r.html).toContain('Its definition.');
  });

  it('renders a booktabs table with a header row', () => {
    const r = compileLatex(
      doc(
        '\\begin{tabular}{lr}\n\\toprule\nName & Value \\\\\n\\midrule\nAlpha & $4$ \\\\\nBeta & $9$ \\\\\n\\bottomrule\n\\end{tabular}',
      ),
    );
    expect(r.html).toContain('<table class="latex-table">');
    expect(r.html).toContain('<th>Name</th>');
    expect(r.html).toContain('<td>Alpha</td>');
    expect(r.html).toContain('latex-math');
    expect(r.diagnostics).toEqual([]);
  });

  it('renders safe hrefs and rejects dangerous schemes', () => {
    const ok = compileLatex(doc('\\href{https://example.org/docs}{the docs} and \\url{https://example.org}'));
    expect(ok.html).toContain('href="https://example.org/docs"');
    expect(ok.html).toContain('>the docs</a>');

    const bad = compileLatex(doc('\\href{javascript:alert(1)}{click me}'));
    expect(bad.html).not.toContain('href="javascript:');
    expect(bad.html).not.toContain('<a href');
    expect(bad.html).toContain('click me');
  });

  it('renders inline formatting', () => {
    const r = compileLatex(doc('\\textbf{bold} \\emph{em} \\textit{it} \\texttt{code} \\underline{under}'));
    expect(r.html).toContain('<strong>bold</strong>');
    expect(r.html).toContain('<em>em</em>');
    expect(r.html).toContain('<code>code</code>');
    expect(r.html).toContain('latex-underline');
  });

  it('collects footnotes into an endnotes section', () => {
    const r = compileLatex(doc('Text with a note.\\footnote{The fine print.} More.'));
    expect(r.html).toContain('latex-footnote-marker');
    expect(r.html).toContain('class="latex-footnotes"');
    expect(r.html).toContain('The fine print.');
    expect(r.diagnostics).toEqual([]);
  });
});

describe('diagnostics', () => {
  it('reports an unmatched opening brace', () => {
    const r = compileLatex(doc('\\textbf{broken text'));
    expect(r.diagnostics.some((d) => d.severity === 'error' && /brace/i.test(d.message))).toBe(true);
  });

  it('reports a mismatched environment end', () => {
    const r = compileLatex(doc('\\begin{itemize}\n\\item one\n\\end{enumerate}'));
    expect(r.diagnostics.some((d) => d.severity === 'error' && /mismatch/i.test(d.message))).toBe(true);
    expect(r.html).toContain('one');
  });

  it('reports an unclosed environment', () => {
    const r = compileLatex(doc('\\begin{itemize}\n\\item one'));
    expect(r.diagnostics.some((d) => d.severity === 'error' && /unclosed/i.test(d.message))).toBe(true);
  });

  it('warns on a missing begin{document} but still renders', () => {
    const r = compileLatex('Just some text without a document.');
    expect(r.html).toContain('Just some text');
    expect(r.diagnostics.some((d) => d.severity === 'warning' && /begin.document/.test(d.message))).toBe(true);
  });

  it('warns on unknown commands and shows the command name', () => {
    const r = compileLatex(doc('Before \\frobnicate{hello} after.'));
    const w = r.diagnostics.find((d) => d.severity === 'warning' && /frobnicate/.test(d.message));
    expect(w).toBeDefined();
    expect(w?.line).toBe(3);
    expect(r.html).toContain('latex-unsupported');
    expect(r.html).toContain('\\frobnicate');
    expect(r.html).toContain('hello');
  });

  it('never throws on empty or malformed input', () => {
    for (const src of ['', ' ', '\\', '\\begin{', '$', '$$', '\\section{', '% only a comment', '}}} {{{']) {
      const r = compileLatex(src);
      expect(typeof r.html).toBe('string');
      expect(Array.isArray(r.diagnostics)).toBe(true);
    }
    expect(compileLatex('').stats).toEqual({ words: 0, chars: 0, lines: 1, math: 0 });
  });
});

describe('stats', () => {
  it('counts characters, lines, words, and math', () => {
    const src = doc('Hello brave new world $x + y$.');
    const r = compileLatex(src);
    expect(r.stats.chars).toBe(src.length);
    expect(r.stats.lines).toBe(src.split('\n').length);
    expect(r.stats.math).toBe(1);
    // "Hello brave new world" plus the math token "x + y" counted loosely.
    expect(r.stats.words).toBeGreaterThanOrEqual(4);
    expect(r.stats.words).toBeLessThanOrEqual(8);
  });

  it('does not inflate the word count with command names', () => {
    const plain = compileLatex(doc('Alpha beta gamma.'));
    const fancy = compileLatex(doc('\\textbf{Alpha} \\emph{beta}-drenched gamma.'));
    expect(plain.stats.words).toBe(3);
    expect(fancy.stats.words).toBeLessThanOrEqual(4);
  });
});

describe('templates', () => {
  it('ships at least four templates with unique ids', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(4);
    const ids = TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('article');
  });

  it('every template compiles with zero diagnostics', () => {
    for (const t of TEMPLATES) {
      const r = compileLatex(t.source);
      expect(r.diagnostics, `${t.id}: ${JSON.stringify(r.diagnostics)}`).toEqual([]);
      expect(r.html.length).toBeGreaterThan(0);
    }
  });

  it('the default article template has a title, equations, and a table', () => {
    const first = TEMPLATES[0] as (typeof TEMPLATES)[number];
    const r = compileLatex(first.source);
    expect(r.meta.title.length).toBeGreaterThan(0);
    expect(r.stats.math).toBeGreaterThanOrEqual(3);
    expect(r.html).toContain('latex-table');
    expect(r.html).toContain('<ul>');
    expect(r.headings.length).toBeGreaterThanOrEqual(2);
  });
});
