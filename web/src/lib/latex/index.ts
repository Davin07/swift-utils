import katex from 'katex';
import { TEMPLATES } from './templates';
import type { LatexTemplate } from './templates';

export type { LatexTemplate };
export { TEMPLATES };

export type LatexDiagnostic = { severity: 'error' | 'warning'; line: number; message: string };
export type LatexHeading = { level: 1 | 2 | 3; title: string; line: number };
export type LatexStats = { words: number; chars: number; lines: number; math: number };
export type LatexMeta = { title: string; author: string; date: string; documentClass: string };
export type LatexCompileResult = {
  html: string;
  headings: LatexHeading[];
  diagnostics: LatexDiagnostic[];
  stats: LatexStats;
  meta: LatexMeta;
};

/* ---------------- string helpers ---------------- */

const isLetter = (ch: string | undefined): boolean =>
  ch !== undefined && ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '@');
const isWs = (ch: string | undefined): boolean =>
  ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r';

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function escapeAttr(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function collapseWs(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

type Cmd = { name: string; star: boolean; after: number };
function readCommand(s: string, pos: number, end: number): Cmd | null {
  if (s[pos] !== '\\') return null;
  let j = pos + 1;
  const start = j;
  while (j < end && isLetter(s[j])) j++;
  if (j === start) return null;
  const star = s[j] === '*';
  if (star) j++;
  return { name: s.slice(start, j - (star ? 1 : 0)), star, after: j };
}

function skipWs(s: string, pos: number, end: number): number {
  let i = pos;
  while (i < end && isWs(s[i])) i++;
  return i;
}

type Group = { start: number; contentEnd: number; after: number };
function readBalanced(s: string, pos: number, end: number, open: string, close: string): Group | null {
  if (s[pos] !== open) return null;
  let depth = 0;
  let i = pos;
  while (i < end) {
    const ch = s[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return { start: pos + 1, contentEnd: i, after: i + 1 };
    }
    i++;
  }
  return null;
}
function readBrace(s: string, pos: number, end: number): Group | null {
  return readBalanced(s, pos, end, '{', '}');
}
function readOptional(s: string, pos: number, end: number): Group | null {
  return readBalanced(s, pos, end, '[', ']');
}

/* Skip whitespace, optional [...] groups and {...} groups. */
function skipArgs(
  s: string,
  pos: number,
  end: number,
  opts: { braces?: number; brackets?: number } = {},
): number {
  let i = pos;
  let bracesLeft = opts.braces ?? 99;
  let bracketsLeft = opts.brackets ?? 99;
  for (;;) {
    i = skipWs(s, i, end);
    if (s[i] === '[' && bracketsLeft > 0) {
      const g = readOptional(s, i, end);
      if (!g) return end;
      i = g.after;
      bracketsLeft--;
      continue;
    }
    if (s[i] === '{' && bracesLeft > 0) {
      const g = readBrace(s, i, end);
      if (!g) return end;
      i = g.after;
      bracesLeft--;
      continue;
    }
    return i;
  }
}

function todayString(): string {
  try {
    return new Date().toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

/* ---------------- plain text (metadata, headings, word count) ---------------- */

const PLAIN_SKIP_ALL = new Set([
  'documentclass', 'usepackage', 'label', 'ref', 'eqref', 'autoref', 'pageref',
  'cite', 'citep', 'citet', 'bibliography', 'bibliographystyle', 'vspace', 'hspace',
  'newcommand', 'renewcommand', 'providecommand', 'input', 'include', 'geometry',
  'hypersetup', 'definecolor', 'color', 'tableofcontents', 'def',
]);

function plainifyString(s: string, depth = 0): string {
  if (depth > 60) return s.replace(/\\[a-zA-Z@]+\*?/g, ' ');
  const end = s.length;
  let out = '';
  let i = 0;
  while (i < end) {
    const ch = s[i];
    if (ch === '\\') {
      const cmd = readCommand(s, i, end);
      if (!cmd) {
        const n = s[i + 1];
        if (n === undefined) break;
        if ('%&_#$'.includes(n) || n === '{' || n === '}') out += n;
        else if (n === '\\' || n === ' ' || n === ',' || n === ';' || n === ':') out += ' ';
        i += 2;
        continue;
      }
      const pos = cmd.after;
      if (cmd.name === 'begin' || cmd.name === 'end') {
        const p = skipWs(s, pos, end);
        const g = readBrace(s, p, end);
        if (!g) {
          i = pos;
          continue;
        }
        const env = s.slice(g.start, g.contentEnd).trim();
        let after = g.after;
        if (cmd.name === 'begin') {
          after = skipArgs(s, after, end, { braces: 0, brackets: 1 });
          if (env === 'tabular' || env === 'tabularx' || env === 'array') {
            after = skipArgs(s, after, end, { braces: env === 'tabularx' ? 2 : 1, brackets: 0 });
          } else if (env === 'letter') {
            const p2 = skipWs(s, after, end);
            const g2 = readBrace(s, p2, end);
            if (g2) {
              out += ' ' + plainifyString(s.slice(g2.start, g2.contentEnd), depth + 1) + ' ';
              after = g2.after;
            }
          }
        } else {
          after = skipWs(s, after, end);
        }
        i = after;
        continue;
      }
      if (cmd.name === 'today') {
        out += ' ' + todayString() + ' ';
        i = pos;
        continue;
      }
      if (cmd.name === 'LaTeX') {
        out += ' LaTeX ';
        i = pos;
        continue;
      }
      if (cmd.name === 'TeX') {
        out += ' TeX ';
        i = pos;
        continue;
      }
      if (cmd.name === 'ldots' || cmd.name === 'dots') {
        out += '… ';
        i = pos;
        continue;
      }
      if (cmd.name === 'href') {
        let p = skipArgs(s, pos, end, { braces: 0, brackets: 1 });
        const g1 = readBrace(s, skipWs(s, p, end), end);
        p = g1 ? g1.after : p;
        const g2 = readBrace(s, skipWs(s, p, end), end);
        if (g2) {
          out += ' ' + plainifyString(s.slice(g2.start, g2.contentEnd), depth + 1) + ' ';
          i = g2.after;
        } else i = p;
        continue;
      }
      if (cmd.name === 'url') {
        const p = skipWs(s, pos, end);
        const g = readBrace(s, p, end);
        if (g) {
          out += ' ' + s.slice(g.start, g.contentEnd).replace(/\\(.)/g, '$1') + ' ';
          i = g.after;
        } else i = pos;
        continue;
      }
      if (cmd.name === 'multicolumn') {
        // \multicolumn{n}{spec}{text}: keep only the text.
        let p = pos;
        for (let k = 0; k < 2; k++) {
          const gk = readBrace(s, skipWs(s, p, end), end);
          if (!gk) break;
          p = gk.after;
        }
        const g3 = readBrace(s, skipWs(s, p, end), end);
        if (g3) {
          out += ' ' + plainifyString(s.slice(g3.start, g3.contentEnd), depth + 1) + ' ';
          i = g3.after;
        } else i = p;
        continue;
      }
      if (PLAIN_SKIP_ALL.has(cmd.name)) {
        i = skipArgs(s, pos, end);
        continue;
      }
      // Generic: drop optional [...] groups, keep {...} group contents.
      let p = skipArgs(s, pos, end, { braces: 0, brackets: 99 });
      const g = readBrace(s, skipWs(s, p, end), end);
      if (g) {
        out += ' ' + plainifyString(s.slice(g.start, g.contentEnd), depth + 1) + ' ';
        p = skipArgs(s, g.after, end, { braces: 99, brackets: 0 });
        i = p;
      } else {
        i = p;
      }
      continue;
    }
    if (ch === '$') {
      i++;
      continue;
    }
    if (ch === '~') {
      out += ' ';
      i++;
      continue;
    }
    if (s.startsWith('---', i)) {
      out += ' — ';
      i += 3;
      continue;
    }
    if (s.startsWith('--', i)) {
      out += ' – ';
      i += 2;
      continue;
    }
    if (s.startsWith('``', i)) {
      out += '“';
      i += 2;
      continue;
    }
    if (s.startsWith("''", i)) {
      out += '”';
      i += 2;
      continue;
    }
    if (ch === '`') {
      out += '‘';
      i++;
      continue;
    }
    if (ch === '{' || ch === '}') {
      i++;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/* ---------------- comments / lines / braces ---------------- */

function verbatimEnd(s: string, from: number): number {
  const idx = s.indexOf('\\end{verbatim}', from);
  if (idx === -1) return -1;
  return idx + '\\end{verbatim}'.length;
}

function stripComments(src: string): string {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    if (src.startsWith('\\begin{verbatim}', i) || src.startsWith('\\begin{verbatim*}', i)) {
      const close = src.startsWith('\\begin{verbatim*}', i) ? '\\end{verbatim*}' : '\\end{verbatim}';
      const idx = src.indexOf(close, i);
      if (idx === -1) {
        out += src.slice(i);
        break;
      }
      const after = idx + close.length;
      out += src.slice(i, after);
      i = after;
      continue;
    }
    const ch = src[i];
    if (ch === '%') {
      // Escaped only when preceded by an odd number of backslashes.
      let bs = 0;
      let k = i - 1;
      while (k >= 0 && src[k] === '\\') {
        bs++;
        k--;
      }
      if (bs % 2 === 0) {
        while (i < n && src[i] !== '\n') i++;
        continue;
      }
    }
    out += ch;
    i++;
  }
  return out;
}

function makeLineIndex(s: string): (pos: number) => number {
  const starts: number[] = [0];
  for (let i = 0; i < s.length; i++) if (s[i] === '\n') starts.push(i + 1);
  return (pos: number) => {
    let lo = 0;
    let hi = starts.length - 1;
    let ans = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if ((starts[mid] as number) <= pos) {
        ans = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return ans + 1;
  };
}

function braceDiagnostics(
  s: string,
  lineAt: (pos: number) => number,
  diags: LatexDiagnostic[],
): void {
  const stack: number[] = [];
  let i = 0;
  let emitted = 0;
  while (i < s.length) {
    if (s.startsWith('\\begin{verbatim}', i)) {
      const after = verbatimEnd(s, i);
      i = after === -1 ? s.length : after;
      continue;
    }
    const ch = s[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '{') stack.push(i);
    else if (ch === '}') {
      if (stack.length === 0) {
        if (emitted < 20) {
          diags.push({ severity: 'error', line: lineAt(i), message: 'Unmatched closing brace' });
          emitted++;
        }
      } else stack.pop();
    }
    i++;
  }
  for (const pos of stack) {
    if (emitted >= 20) break;
    diags.push({ severity: 'error', line: lineAt(pos), message: 'Unmatched opening brace' });
    emitted++;
  }
}

/* ---------------- metadata ---------------- */

function extractMetaArg(preamble: string, name: string): string {
  let idx = 0;
  while (idx < preamble.length) {
    const found = preamble.indexOf('\\' + name, idx);
    if (found === -1) return '';
    const afterName = found + 1 + name.length;
    if (isLetter(preamble[afterName])) {
      idx = afterName;
      continue;
    }
    let p = afterName;
    if (preamble[p] === '*') p++;
    p = skipArgs(preamble, p, preamble.length, { braces: 0, brackets: 99 });
    p = skipWs(preamble, p, preamble.length);
    const g = readBrace(preamble, p, preamble.length);
    if (!g) return '';
    return collapseWs(plainifyString(preamble.slice(g.start, g.contentEnd)));
  }
  return '';
}

function extractMeta(preamble: string): LatexMeta {
  return {
    title: extractMetaArg(preamble, 'title'),
    author: extractMetaArg(preamble, 'author'),
    date: extractMetaArg(preamble, 'date'),
    documentClass: extractMetaArg(preamble, 'documentclass'),
  };
}

/* ---------------- parser ---------------- */

type Range = { start: number; end: number };

const SECTION_LEVELS: Record<string, 1 | 2 | 3> = {
  section: 1,
  subsection: 2,
  subsubsection: 3,
};
const FORMAT_TAGS: Record<string, string> = {
  textbf: '<strong>$1</strong>',
  textit: '<em>$1</em>',
  emph: '<em>$1</em>',
  textsl: '<em>$1</em>',
  texttt: '<code>$1</code>',
  textsc: '<span class="latex-textsc">$1</span>',
  underline: '<span class="latex-underline">$1</span>',
  text: '$1',
  mbox: '$1',
  textnormal: '$1',
  textmd: '$1',
  textrm: '$1',
};
const SWITCH_NOOP = new Set([
  'centering', 'raggedright', 'raggedleft', 'noindent', 'small', 'footnotesize',
  'scriptsize', 'tiny', 'normalsize', 'large', 'Large', 'LARGE', 'huge', 'Huge',
  'bfseries', 'itshape', 'slshape', 'scshape', 'em', 'rmfamily', 'sffamily',
  'ttfamily', 'mdseries', 'upshape', 'normalfont', 'displaystyle', 'textstyle',
  'limits', 'nolimits', 'pagebreak', 'linebreak', 'allowbreak', 'break',
]);
const CONSUME_ONE_BRACE = new Set([
  'label', 'ref', 'eqref', 'autoref', 'pageref', 'cite', 'citep', 'citet', 'citeauthor',
  'citeyear', 'bibliography', 'bibliographystyle', 'vspace', 'hspace', 'color',
  'signature', 'address', 'urlskip', 'title', 'author', 'date', 'geometry',
]);
const MATH_ENVS = new Set([
  'equation', 'equation*', 'displaymath', 'align', 'align*', 'gather', 'gather*',
  'multline', 'multline*', 'math',
]);
const THEOREM_ENVS = new Set([
  'theorem', 'lemma', 'proposition', 'corollary', 'definition', 'example', 'remark', 'proof',
]);

function safeHref(url: string): boolean {
  const u = url.trim();
  if (!u) return false;
  if (/[\s"'`]/.test(u)) return false;
  return /^(https?:\/\/|mailto:|#)/i.test(u);
}

function unescapeTex(s: string): string {
  return s.replace(/\\(.)/g, '$1').trim();
}

function stripMathNoops(tex: string): string {
  let out = '';
  let i = 0;
  while (i < tex.length) {
    const cmd = tex[i] === '\\' ? readCommand(tex, i, tex.length) : null;
    if (cmd && (cmd.name === 'label' || cmd.name === 'tag' || cmd.name === 'nonumber' || cmd.name === 'notag')) {
      i = skipArgs(tex, cmd.after, tex.length, { braces: 1, brackets: 0 });
      continue;
    }
    out += tex[i];
    i++;
  }
  return out;
}

class Parser {
  private readonly src: string;
  private readonly base: number;
  private readonly lineAtAbs: (pos: number) => number;
  private readonly meta: LatexMeta;
  readonly diags: LatexDiagnostic[];
  readonly headings: LatexHeading[] = [];
  readonly footnotes: string[] = [];
  mathCount = 0;
  private titleDone = false;
  private depth = 0;

  constructor(
    src: string,
    base: number,
    lineAtAbs: (pos: number) => number,
    meta: LatexMeta,
    diags: LatexDiagnostic[],
  ) {
    this.src = src;
    this.base = base;
    this.lineAtAbs = lineAtAbs;
    this.meta = meta;
    this.diags = diags;
  }

  private line(pos: number): number {
    return this.lineAtAbs(this.base + pos);
  }
  private diag(severity: 'error' | 'warning', pos: number, message: string): void {
    this.diags.push({ severity, line: this.line(pos), message });
  }

  titleBlock(): string {
    if (this.titleDone) return '';
    this.titleDone = true;
    const { title, author, date } = this.meta;
    if (!title && !author && !date) return '';
    let h = '<header class="latex-title-block">';
    if (title) h += `<h1 class="latex-title">${escapeHtml(title)}</h1>`;
    if (author) h += `<p class="latex-author">${escapeHtml(author)}</p>`;
    if (date) h += `<p class="latex-date">${escapeHtml(date)}</p>`;
    h += '</header>';
    return h;
  }
  get titleEmitted(): boolean {
    return this.titleDone;
  }

  /* ----- low level ----- */

  private cmdAt(pos: number, end: number): Cmd | null {
    return readCommand(this.src, pos, end);
  }

  private braceArg(pos: number, end: number): { g: Group | null; next: number } {
    const p = skipWs(this.src, pos, end);
    const g = readBrace(this.src, p, end);
    if (g) return { g, next: g.after };
    // Unbalanced brace: treat rest of range as the argument.
    if (this.src[p] === '{') return { g: null, next: end };
    return { g: null, next: pos };
  }

  private skipCmdArgs(pos: number, end: number, braces = 99, brackets = 99): number {
    return skipArgs(this.src, pos, end, { braces, brackets });
  }

  /* ----- math ----- */

  private renderMath(texRaw: string, display: boolean, pos: number): string {
    this.mathCount++;
    const tex = stripMathNoops(texRaw);
    if (!tex.trim()) {
      this.diag('error', pos, 'Empty math expression');
      return `<span class="latex-math-error"></span>`;
    }
    try {
      const html = katex.renderToString(tex, {
        displayMode: display,
        throwOnError: true,
        trust: false,
        strict: 'ignore',
      });
      return display
        ? `<div class="latex-math-display">${html}</div>`
        : `<span class="latex-math">${html}</span>`;
    } catch (e) {
      const msg = (e instanceof Error ? e.message : String(e)).replace(/\s+/g, ' ').slice(0, 180);
      this.diag('error', pos, `Invalid math: ${msg}`);
      return `<span class="latex-math-error">${escapeHtml(tex.trim())}</span>`;
    }
  }

  private findClosingDelim(from: number, end: number, delim: string): number {
    const idx = this.src.indexOf(delim, from);
    if (idx === -1 || idx + delim.length > end) return -1;
    return idx;
  }

  /* Parse a math opener at pos ($, $$, \(, \[). Returns null if not math. */
  private parseMathAt(
    pos: number,
    end: number,
    blockLimit: number,
  ): { html: string; next: number } | null {
    const s = this.src;
    if (s.startsWith('$$', pos)) {
      const close = this.findClosingDelim(pos + 2, end, '$$');
      if (close === -1) {
        this.diag('error', pos, 'Unclosed display math');
        const html = this.renderMath(s.slice(pos + 2, end), true, pos);
        return { html, next: end };
      }
      return { html: this.renderMath(s.slice(pos + 2, close), true, pos), next: close + 2 };
    }
    if (s.startsWith('\\[', pos)) {
      const close = this.findClosingDelim(pos + 2, end, '\\]');
      if (close === -1) {
        this.diag('error', pos, 'Unclosed display math');
        const html = this.renderMath(s.slice(pos + 2, end), true, pos);
        return { html, next: end };
      }
      return { html: this.renderMath(s.slice(pos + 2, close), true, pos), next: close + 2 };
    }
    if (s.startsWith('\\(', pos)) {
      const close = this.findClosingDelim(pos + 2, end, '\\)');
      if (close === -1) {
        this.diag('error', pos, 'Unclosed inline math');
        this.mathCount++;
        return {
          html: `<span class="latex-math-error">${escapeHtml(s.slice(pos, end))}</span>`,
          next: end,
        };
      }
      return { html: this.renderMath(s.slice(pos + 2, close), false, pos), next: close + 2 };
    }
    if (s[pos] === '$') {
      const limit = Math.min(end, blockLimit);
      let j = pos + 1;
      while (j < limit) {
        const c = s[j];
        if (c === '\\') {
          j += 2;
          continue;
        }
        if (c === '$') {
          return { html: this.renderMath(s.slice(pos + 1, j), false, pos), next: j + 1 };
        }
        j++;
      }
      // Unclosed within this paragraph/range.
      this.diag('error', pos, 'Unclosed inline math');
      this.mathCount++;
      const stop = Math.min(end, blockLimit);
      return {
        html: `<span class="latex-math-error">${escapeHtml(s.slice(pos, stop))}</span>`,
        next: stop,
      };
    }
    return null;
  }

  private isDisplayMathOpen(pos: number): boolean {
    return this.src.startsWith('$$', pos) || this.src.startsWith('\\[', pos);
  }

  private renderMathEnv(env: string, content: Range): string {
    let tex = this.src.slice(content.start, content.end).trim();
    const stripOuter = (t: string, name: string): string => {
      const open = `\\begin{${name}}`;
      const openStar = `\\begin{${name}*}`;
      const close = `\\end{${name}}`;
      const closeStar = `\\end{${name}*}`;
      let t2 = t;
      if (t2.startsWith(openStar)) t2 = t2.slice(openStar.length);
      else if (t2.startsWith(open)) t2 = t2.slice(open.length);
      if (t2.endsWith(closeStar)) t2 = t2.slice(0, -closeStar.length);
      else if (t2.endsWith(close)) t2 = t2.slice(0, -close.length);
      return t2.trim();
    };
    // Drop a trailing row separator before wrapping in an alignment env.
    const dropTrailingSep = (t: string): string => t.replace(/\\\\\s*$/, '').trim();
    if (env === 'align' || env === 'align*') {
      tex = dropTrailingSep(stripOuter(tex, 'aligned'));
      tex = `\\begin{aligned}${tex}\\end{aligned}`;
    } else if (env === 'gather' || env === 'gather*') {
      tex = dropTrailingSep(stripOuter(tex, 'gathered'));
      tex = `\\begin{gathered}${tex}\\end{gathered}`;
    } else if (env === 'multline' || env === 'multline*') {
      tex = dropTrailingSep(stripOuter(tex, 'gathered'));
      tex = `\\begin{gathered}${tex}\\end{gathered}`;
    }
    return this.renderMath(tex, true, content.start);
  }

  /* ----- environments ----- */

  private findEnvEnd(
    start: number,
    envName: string,
    end: number,
    beginPos: number,
  ): { contentEnd: number; after: number } {
    const s = this.src;
    const stack: string[] = [];
    let i = start;
    while (i < end) {
      if (s.startsWith('\\begin{verbatim}', i) || s.startsWith('\\begin{verbatim*}', i)) {
        const close = s.startsWith('\\begin{verbatim*}', i) ? '\\end{verbatim*}' : '\\end{verbatim}';
        const idx = s.indexOf(close, i);
        if (idx === -1 || idx + close.length > end) {
          this.diag('error', i, "Unclosed environment 'verbatim'");
          return { contentEnd: end, after: end };
        }
        i = idx + close.length;
        continue;
      }
      const cmd = this.cmdAt(i, end);
      if (cmd && (cmd.name === 'begin' || cmd.name === 'end')) {
        const { g, next } = this.braceArg(cmd.after, end);
        if (!g) {
          i = Math.max(next, cmd.after);
          continue;
        }
        const env2 = s.slice(g.start, g.contentEnd).trim();
        if (cmd.name === 'begin') {
          stack.push(env2);
          i = g.after;
          continue;
        }
        // \end{env2}
        if (stack.length === 0) {
          if (env2 === envName) return { contentEnd: i, after: g.after };
          this.diag('error', i, `Mismatched \\end{${env2}}; expected \\end{${envName}}`);
          return { contentEnd: i, after: g.after };
        }
        const top = stack[stack.length - 1] as string;
        if (env2 === top) {
          stack.pop();
          i = g.after;
          continue;
        }
        this.diag('error', i, `Mismatched \\end{${env2}}; expected \\end{${top}}`);
        if (env2 === envName) return { contentEnd: i, after: g.after };
        stack.pop();
        i = g.after;
        continue;
      }
      i++;
    }
    this.diag('error', beginPos, `Unclosed environment '${envName}'`);
    return { contentEnd: end, after: end };
  }

  private renderEnvironment(beginPos: number, cmdAfter: number, end: number): { html: string; next: number } {
    const s = this.src;
    const { g, next } = this.braceArg(cmdAfter, end);
    if (!g) return { html: '', next: Math.max(next, cmdAfter) };
    const env = s.slice(g.start, g.contentEnd).trim();
    let pos = g.after;

    // Optional [...] argument (placement, placement-ish, theorem note...).
    let optRange: Range | null = null;
    const p0 = skipWs(s, pos, end);
    if (s[p0] === '[') {
      const og = readOptional(s, p0, end);
      if (og) {
        optRange = { start: og.start, end: og.contentEnd };
        pos = og.after;
      }
    }

    if (env === 'verbatim' || env === 'verbatim*') {
      const close = env === 'verbatim*' ? '\\end{verbatim*}' : '\\end{verbatim}';
      const idx = s.indexOf(close, pos);
      let contentEnd = end;
      let after = end;
      if (idx === -1 || idx + close.length > end) {
        this.diag('error', beginPos, "Unclosed environment 'verbatim'");
      } else {
        contentEnd = idx;
        after = idx + close.length;
      }
      let raw = s.slice(pos, contentEnd);
      raw = raw.replace(/^\r?\n/, '').replace(/\r?\n$/, '');
      return { html: `<pre class="latex-verbatim">${escapeHtml(raw)}</pre>`, next: after };
    }

    let recipient: Range | null = null;
    if (env === 'letter') {
      const { g: rg, next: rn } = this.braceArg(pos, end);
      if (rg) {
        recipient = { start: rg.start, end: rg.contentEnd };
        pos = rn;
      }
    }
    if (env === 'tabular' || env === 'array') {
      pos = this.skipCmdArgs(pos, end, 1, 0);
    } else if (env === 'tabularx') {
      pos = this.skipCmdArgs(pos, end, 2, 0);
    }

    const contentStart = pos;
    const { contentEnd, after } = this.findEnvEnd(contentStart, env, end, beginPos);
    const content: Range = { start: contentStart, end: contentEnd };

    if (MATH_ENVS.has(env)) {
      return { html: this.renderMathEnv(env, content), next: after };
    }
    if (env === 'document') {
      return { html: this.parseBlocks(content.start, content.end), next: after };
    }
    if (env === 'abstract') {
      return {
        html: `<section class="latex-abstract">${this.parseBlocks(content.start, content.end)}</section>`,
        next: after,
      };
    }
    if (env === 'quote' || env === 'quotation') {
      return { html: `<blockquote>${this.parseBlocks(content.start, content.end)}</blockquote>`, next: after };
    }
    if (env === 'center') {
      return {
        html: `<div class="latex-center">${this.parseBlocks(content.start, content.end)}</div>`,
        next: after,
      };
    }
    if (env === 'itemize' || env === 'enumerate' || env === 'description') {
      return { html: this.renderList(env, content), next: after };
    }
    if (env === 'tabular' || env === 'tabularx' || env === 'array' || env === 'longtable') {
      return { html: this.renderTable(content), next: after };
    }
    if (env === 'table' || env === 'figure') {
      const cls = env === 'table' ? 'latex-float latex-table-float' : 'latex-float latex-figure-float';
      return { html: `<figure class="${cls}">${this.parseBlocks(content.start, content.end)}</figure>`, next: after };
    }
    if (env === 'letter') {
      const head = recipient
        ? `<p class="latex-letter-recipient">${this.parseInline(recipient.start, recipient.end, 'inline').html.trim()}</p>`
        : '';
      return {
        html: `<div class="latex-letter">${head}${this.parseBlocks(content.start, content.end)}</div>`,
        next: after,
      };
    }
    if (THEOREM_ENVS.has(env)) {
      const label = optRange ? collapseWs(this.plainRange(optRange)) : '';
      const titleWord = env.charAt(0).toUpperCase() + env.slice(1);
      const headText = label ? `${titleWord} (${label})` : titleWord;
      if (env === 'proof') {
        return {
          html: `<div class="latex-proof"><p class="latex-proof-title"><em>Proof.</em></p>${this.parseBlocks(content.start, content.end)}</div>`,
          next: after,
        };
      }
      return {
        html: `<div class="latex-theorem"><p class="latex-theorem-title"><strong>${escapeHtml(headText)}.</strong></p>${this.parseBlocks(content.start, content.end)}</div>`,
        next: after,
      };
    }
    // Unknown environment: warn, but still show its contents.
    this.diag('warning', beginPos, `Unknown environment '${env}'`);
    return { html: this.parseBlocks(content.start, content.end), next: after };
  }

  private plainRange(r: Range): string {
    return plainifyString(this.src.slice(r.start, r.end));
  }

  private splitItems(content: Range): { label: Range | null; start: number; end: number }[] {
    const s = this.src;
    const items: { label: Range | null; start: number; end: number }[] = [];
    let depth = 0;
    let curStart = content.start;
    let curLabel: Range | null = null;
    let hasItem = false;
    let i = content.start;
    while (i < content.end) {
      if (s.startsWith('\\begin{verbatim}', i) || s.startsWith('\\begin{verbatim*}', i)) {
        const close = s.startsWith('\\begin{verbatim*}', i) ? '\\end{verbatim*}' : '\\end{verbatim}';
        const idx = s.indexOf(close, i + 1);
        i = idx === -1 || idx + close.length > content.end ? content.end : idx + close.length;
        continue;
      }
      const cmd = this.cmdAt(i, content.end);
      if (cmd && cmd.name === 'begin') {
        depth++;
        i = cmd.after;
        continue;
      }
      if (cmd && cmd.name === 'end') {
        depth = Math.max(0, depth - 1);
        i = cmd.after;
        continue;
      }
      if (cmd && cmd.name === 'item' && depth === 0) {
        if (hasItem || s.slice(curStart, i).trim()) {
          items.push({ label: curLabel, start: curStart, end: i });
        }
        let p = skipWs(s, cmd.after, content.end);
        let label: Range | null = null;
        if (s[p] === '[') {
          const og = readOptional(s, p, content.end);
          if (og) {
            label = { start: og.start, end: og.contentEnd };
            p = og.after;
          }
        }
        curStart = p;
        curLabel = label;
        hasItem = true;
        i = p;
        continue;
      }
      i++;
    }
    if (hasItem || s.slice(curStart, content.end).trim()) {
      items.push({ label: curLabel, start: curStart, end: content.end });
    }
    return items;
  }

  private renderList(env: string, content: Range): string {
    const items = this.splitItems(content);
    const renderItem = (start: number, end: number): string => {
      let inner = this.parseBlocks(start, end);
      // Unwrap a lone paragraph so <li>text</li> stays tight.
      const openCount = inner.split('<p>').length - 1;
      if (openCount === 1 && inner.startsWith('<p>') && inner.endsWith('</p>')) {
        inner = inner.slice(3, -4);
      }
      return inner;
    };
    if (env === 'description') {
      let h = '<dl>';
      for (const it of items) {
        if (it.label) h += `<dt>${escapeHtml(collapseWs(this.plainRange(it.label)))}</dt>`;
        h += `<dd>${renderItem(it.start, it.end)}</dd>`;
      }
      return h + '</dl>';
    }
    const tag = env === 'enumerate' ? 'ol' : 'ul';
    let h = `<${tag}>`;
    for (const it of items) {
      const labelHtml = it.label
        ? `<strong>${escapeHtml(collapseWs(this.plainRange(it.label)))}</strong> `
        : '';
      h += `<li>${labelHtml}${renderItem(it.start, it.end)}</li>`;
    }
    return h + `</${tag}>`;
  }

  /* ----- tabular ----- */

  private splitTopLevel(
    start: number,
    end: number,
    isSep: (i: number, braceDepth: number) => number,
  ): Range[] {
    const s = this.src;
    const parts: Range[] = [];
    let depth = 0;
    let segStart = start;
    let i = start;
    while (i < end) {
      const ch = s[i] as string;
      if (ch === '{') depth++;
      else if (ch === '}') depth = Math.max(0, depth - 1);
      const consumed = isSep(i, depth);
      if (consumed > 0) {
        parts.push({ start: segStart, end: i });
        i += consumed;
        segStart = i;
        continue;
      }
      if (ch === '\\') i++;
      i++;
    }
    parts.push({ start: segStart, end });
    return parts;
  }

  private renderTable(content: Range): string {
    const s = this.src;
    const whole = s.slice(content.start, content.end);
    const hasBooktabs = /\\(toprule|midrule|bottomrule)\b/.test(whole);

    const rowRanges = this.splitTopLevel(content.start, content.end, (i, depth) => {
      if (depth !== 0) return 0;
      return s[i] === '\\' && s[i + 1] === '\\' ? 2 : 0;
    });

    type Row = { range: Range; leading: string[]; trailing: string[] };
    const rows: Row[] = [];
    for (const r0 of rowRanges) {
      let start = r0.start;
      let end = r0.end;
      const leading: string[] = [];
      const trailing: string[] = [];
      // Leading rules: \hline, \toprule, \midrule, \bottomrule, \cline{...}
      for (;;) {
        const p = skipWs(s, start, end);
        const cmd = this.cmdAt(p, end);
        if (!cmd) break;
        if (['hline', 'toprule', 'midrule', 'bottomrule'].includes(cmd.name)) {
          leading.push(cmd.name);
          start = cmd.after;
          continue;
        }
        if (cmd.name === 'cline') {
          leading.push('cline');
          start = this.skipCmdArgs(cmd.after, end, 1, 0);
          continue;
        }
        break;
      }
      // Trailing rules at the very end of the row.
      for (;;) {
        let e = end;
        while (e > start && isWs(s[e - 1])) e--;
        const m = /\\(hline|toprule|midrule|bottomrule)$/.exec(s.slice(start, e));
        if (!m || !m[1]) break;
        trailing.push(m[1]);
        end = e - m[0].length;
      }
      // Also strip any rule commands left anywhere in the row (mid-row rules).
      rows.push({ range: { start, end }, leading, trailing });
    }
    const nonEmpty = rows.filter((r) => s.slice(r.range.start, r.range.end).trim() !== '');

    let headerIdx = -1;
    if (nonEmpty.length > 1) {
      if (hasBooktabs) headerIdx = 0;
      else {
        for (let k = 0; k < nonEmpty.length; k++) {
          const r = nonEmpty[k] as Row;
          if (k > 0 && r.leading.includes('hline')) {
            headerIdx = k - 1;
            break;
          }
          if (k === 0 && r.trailing.includes('hline')) {
            headerIdx = 0;
            break;
          }
        }
      }
    }

    const renderCell = (cell: Range, isHeader: boolean): string => {
      const tag = isHeader ? 'th' : 'td';
      const cs = skipWs(s, cell.start, cell.end);
      const cmd = this.cmdAt(cs, cell.end);
      if (cmd && cmd.name === 'multicolumn') {
        let p = cmd.after;
        const nG = readBrace(s, skipWs(s, p, cell.end), cell.end);
        const nRaw = nG ? s.slice(nG.start, nG.contentEnd).trim() : '';
        p = nG ? nG.after : p;
        p = this.skipCmdArgs(p, cell.end, 1, 0);
        const tG = readBrace(s, skipWs(s, p, cell.end), cell.end);
        const innerRange: Range = tG
          ? { start: tG.start, end: tG.contentEnd }
          : { start: p, end: cell.end };
        const n = parseInt(nRaw, 10);
        const attr = Number.isFinite(n) && n > 1 && n <= 50 ? ` colspan="${n}"` : '';
        const inner = this.parseInline(innerRange.start, innerRange.end, 'inline').html.trim();
        return `<${tag}${attr}>${inner}</${tag}>`;
      }
      if (cmd && cmd.name === 'multirow') {
        // \multirow{n}{*}{text}: render the text argument.
        let p = cmd.after;
        for (let k = 0; k < 2; k++) p = this.skipCmdArgs(p, cell.end, 1, 0);
        const tG = readBrace(s, skipWs(s, p, cell.end), cell.end);
        const innerRange: Range = tG
          ? { start: tG.start, end: tG.contentEnd }
          : { start: cell.start, end: cell.end };
        const inner = this.parseInline(innerRange.start, innerRange.end, 'inline').html.trim();
        return `<${tag}>${inner}</${tag}>`;
      }
      const inner = this.parseInline(cell.start, cell.end, 'inline').html.trim();
      return `<${tag}>${inner}</${tag}>`;
    };

    const renderRow = (r: Row, isHeader: boolean): string => {
      // Split cells on unescaped & at brace depth 0, outside math.
      const cells: Range[] = [];
      let depth = 0;
      let inMath = false;
      let seg = r.range.start;
      let i = r.range.start;
      while (i < r.range.end) {
        const ch = s[i] as string;
        if (ch === '\\') {
          i += 2;
          continue;
        }
        if (ch === '{') depth++;
        else if (ch === '}') depth = Math.max(0, depth - 1);
        else if (ch === '$' && depth === 0) inMath = !inMath;
        else if (ch === '&' && depth === 0 && !inMath) {
          cells.push({ start: seg, end: i });
          seg = i + 1;
        }
        i++;
      }
      cells.push({ start: seg, end: r.range.end });
      // Drop rule commands that survived inside the row text.
      const cleaned = cells.map((c) => this.stripRuleCommands(c));
      return `<tr>${cleaned.map((c) => renderCell(c, isHeader)).join('')}</tr>`;
    };

    let h = '<table class="latex-table">';
    const bodyRows: Row[] = [];
    nonEmpty.forEach((r, idx) => {
      if (idx === headerIdx) {
        h += `<thead>${renderRow(r, true)}</thead>`;
      } else bodyRows.push(r);
    });
    h += `<tbody>${bodyRows.map((r) => renderRow(r, false)).join('')}</tbody>`;
    h += '</table>';
    return h;
  }

  private stripRuleCommands(r: Range): Range {
    // Remove \hline/\toprule/\midrule/\bottomrule/\cline{..} tokens inside a cell range
    // by returning a trimmed range only when they are at the edges; mid-cell rules are
    // handled by the inline parser as silent no-ops. Edge trimming is enough here.
    let start = r.start;
    let end = r.end;
    for (;;) {
      const p = skipWs(this.src, start, end);
      const cmd = this.cmdAt(p, end);
      if (cmd && ['hline', 'toprule', 'midrule', 'bottomrule'].includes(cmd.name)) {
        start = cmd.after;
        continue;
      }
      if (cmd && cmd.name === 'cline') {
        start = this.skipCmdArgs(cmd.after, end, 1, 0);
        continue;
      }
      break;
    }
    while (end > start && isWs(this.src[end - 1])) end--;
    return { start, end };
  }

  /* ----- inline ----- */

  private parseInlineNested(start: number, end: number): string {
    if (this.depth > 60) return escapeHtml(this.src.slice(start, end));
    this.depth++;
    try {
      return this.parseInline(start, end, 'inline').html;
    } finally {
      this.depth--;
    }
  }

  private isBlockTrigger(pos: number, end: number): boolean {
    if (this.isDisplayMathOpen(pos)) return true;
    const cmd = this.cmdAt(pos, end);
    if (!cmd) return false;
    if (cmd.name === 'begin' || cmd.name === 'end') return true;
    if (cmd.name in SECTION_LEVELS) return true;
    return (
      cmd.name === 'paragraph' ||
      cmd.name === 'subparagraph' ||
      cmd.name === 'maketitle' ||
      cmd.name === 'caption' ||
      cmd.name === 'newpage' ||
      cmd.name === 'clearpage'
    );
  }

  private blankLineAt(pos: number, end: number): number {
    // If a whitespace run at pos contains >= 2 newlines, return its end index, else -1.
    let i = pos;
    let newlines = 0;
    while (i < end && isWs(this.src[i])) {
      if (this.src[i] === '\n') newlines++;
      i++;
    }
    return newlines >= 2 ? i : -1;
  }

  parseInline(
    start: number,
    end: number,
    mode: 'block' | 'inline',
  ): { html: string; next: number } {
    const s = this.src;
    let out = '';
    let i = start;

    const pushSpace = () => {
      if (out && !out.endsWith(' ') && !out.endsWith(String.fromCharCode(160))) out += ' ';
    };

    while (i < end) {
      if (mode === 'block') {
        if (isWs(s[i]) && this.blankLineAt(i, end) !== -1) break;
        if (i > start && this.isBlockTrigger(i, end)) break;
      }
      const ch = s[i] as string;

      // Whitespace run -> single space.
      if (isWs(ch)) {
        let j = i;
        while (j < end && isWs(s[j])) j++;
        if (mode === 'block' && this.blankLineAt(i, end) !== -1) {
          i = j;
          break;
        }
        pushSpace();
        i = j;
        continue;
      }

      // Math openers.
      if (ch === '$' || s.startsWith('\\(', i) || s.startsWith('\\[', i)) {
        if (mode === 'block' && this.isDisplayMathOpen(i)) break;
        // Inline $ must stop at a blank line in block mode.
        let limit = end;
        if (mode === 'block' && ch === '$' && !s.startsWith('$$', i)) {
          // Find blank line boundary for the unclosed case.
          let scan = i + 1;
          let nl = 0;
          while (scan < end) {
            if (s[scan] === '\n') {
              nl++;
              if (nl === 2) break;
            } else if (!isWs(s[scan])) nl = 0;
            if (s[scan] === '$' && s[scan - 1] !== '\\') break;
            scan++;
          }
          if (nl >= 2) limit = scan;
        }
        const m = this.parseMathAt(i, end, limit === end ? end : limit);
        if (m) {
          out += m.html;
          i = m.next;
          continue;
        }
      }

      // TeX punctuation shorthands.
      if (s.startsWith('---', i)) {
        out += '—';
        i += 3;
        continue;
      }
      if (s.startsWith('--', i)) {
        out += '–';
        i += 2;
        continue;
      }
      if (s.startsWith('``', i)) {
        out += '“';
        i += 2;
        continue;
      }
      if (s.startsWith("''", i)) {
        out += '”';
        i += 2;
        continue;
      }
      if (ch === '`') {
        out += '‘';
        i++;
        continue;
      }
      if (ch === '~') {
        out += String.fromCharCode(160);
        i++;
        continue;
      }
      if (ch === '{' || ch === '}') {
        i++;
        continue;
      }

      if (ch === '\\') {
        const nextCh = s[i + 1];
        if (nextCh === undefined) {
          i++;
          break;
        }
        if (!isLetter(nextCh)) {
          // Single-character command.
          if ('%&_#$'.includes(nextCh) || nextCh === '{' || nextCh === '}') {
            out += escapeHtml(nextCh);
            i += 2;
            continue;
          }
          if (nextCh === '\\') {
            out += '<br>';
            i += 2;
            // Optional spacing argument: \\[2pt]
            if (s[i] === '[') {
              const og = readOptional(s, i, end);
              if (og) i = og.after;
            }
            continue;
          }
          if (nextCh === ' ') {
            out += ' ';
            i += 2;
            continue;
          }
          if (nextCh === ',' || nextCh === ';' || nextCh === ':') {
            out += String.fromCharCode(8201);
            i += 2;
            continue;
          }
          if (nextCh === '(' || nextCh === ')' || nextCh === '[' || nextCh === ']') {
            // Stray math delimiters (matched ones handled above).
            i += 2;
            continue;
          }
          // \/ \! and any other escaped char: drop spacing commands, else literal.
          if (nextCh === '/' || nextCh === '!') {
            i += 2;
            continue;
          }
          out += escapeHtml(nextCh);
          i += 2;
          continue;
        }

        const cmd = this.cmdAt(i, end) as Cmd;
        const pos = cmd.after;
        const name = cmd.name;

        // Environments encountered inline (cells, headings, footnotes...).
        if (name === 'begin') {
          const r = this.renderEnvironment(i, pos, end);
          out += r.html;
          i = Math.max(r.next, pos);
          continue;
        }
        if (name === 'end') {
          const { g, next } = this.braceArg(pos, end);
          const envName = g ? s.slice(g.start, g.contentEnd).trim() : '';
          this.diag('error', i, `Unexpected \\end{${envName}}`);
          i = Math.max(next, pos);
          continue;
        }

        // Formatting with a brace argument.
        const fmt = FORMAT_TAGS[name];
        if (fmt) {
          const p = this.skipCmdArgs(pos, end, 0, 99);
          const { g, next } = this.braceArg(p, end);
          if (g) {
            const inner = this.parseInlineNested(g.start, g.contentEnd);
            out += fmt.replace('$1', () => inner);
            i = next;
          } else i = Math.max(next, p);
          continue;
        }

        if (name === 'textcolor') {
          let p = this.skipCmdArgs(pos, end, 1, 0);
          const { g, next } = this.braceArg(p, end);
          if (g) {
            out += this.parseInlineNested(g.start, g.contentEnd);
            i = next;
          } else i = p;
          continue;
        }

        if (name === 'href') {
          let p = this.skipCmdArgs(pos, end, 0, 99);
          const u = this.braceArg(p, end);
          p = u.next;
          const t = this.braceArg(p, end);
          const inner = t.g ? this.parseInlineNested(t.g.start, t.g.contentEnd) : '';
          const url = u.g ? unescapeTex(s.slice(u.g.start, u.g.contentEnd)) : '';
          out += safeHref(url) ? `<a href="${escapeAttr(url)}">${inner}</a>` : inner;
          i = Math.max(t.next, p);
          continue;
        }

        if (name === 'url') {
          const { g, next } = this.braceArg(pos, end);
          const url = g ? unescapeTex(s.slice(g.start, g.contentEnd)) : '';
          const text = escapeHtml(url);
          out += safeHref(url) ? `<a href="${escapeAttr(url)}"><code>${text}</code></a>` : `<code>${text}</code>`;
          i = next;
          continue;
        }

        if (name === 'footnote') {
          const { g, next } = this.braceArg(pos, end);
          const inner = g ? this.parseInlineNested(g.start, g.contentEnd) : '';
          const n = this.footnotes.length + 1;
          this.footnotes.push(inner);
          out += `<sup class="latex-footnote-marker"><a href="#fn-${n}" id="fnref-${n}">${n}</a></sup>`;
          i = next;
          continue;
        }

        if (name === 'opening' || name === 'closing') {
          const { g, next } = this.braceArg(pos, end);
          const inner = g ? this.parseInlineNested(g.start, g.contentEnd) : '';
          out += `<p class="latex-${name}">${inner.trim()}</p>`;
          i = next;
          continue;
        }

        if (name === 'maketitle') {
          out += this.titleBlock();
          i = pos;
          continue;
        }

        if (name === 'caption') {
          const { g, next } = this.braceArg(pos, end);
          const inner = g ? this.parseInlineNested(g.start, g.contentEnd) : '';
          out += `<p class="latex-caption">${inner.trim()}</p>`;
          i = next;
          continue;
        }

        if (name in SECTION_LEVELS) {
          const { g, next } = this.braceArg(pos, end);
          const inner = g ? this.parseInlineNested(g.start, g.contentEnd) : '';
          out += inner;
          i = next;
          continue;
        }

        if (name === 'paragraph' || name === 'subparagraph') {
          const p = this.skipCmdArgs(pos, end, 0, 1);
          const { g, next } = this.braceArg(p, end);
          const inner = g ? this.parseInlineNested(g.start, g.contentEnd) : '';
          out += `<strong>${inner}</strong>`;
          i = next;
          continue;
        }

        if (name === 'item') {
          // Labels are consumed by the list splitter; stray \item is silent.
          i = this.skipCmdArgs(pos, end, 0, 1);
          continue;
        }

        if (name === 'LaTeX') {
          out += 'LaTeX';
          i = pos;
          continue;
        }
        if (name === 'TeX') {
          out += 'TeX';
          i = pos;
          continue;
        }
        if (name === 'today') {
          out += escapeHtml(todayString());
          i = pos;
          continue;
        }
        if (name === 'ldots' || name === 'dots') {
          out += '…';
          i = pos;
          continue;
        }
        if (name === 'textendash') {
          out += '–';
          i = pos;
          continue;
        }
        if (name === 'textemdash') {
          out += '—';
          i = pos;
          continue;
        }
        if (name === 'textquoteleft') {
          out += '‘';
          i = pos;
          continue;
        }
        if (name === 'textquoteright') {
          out += '’';
          i = pos;
          continue;
        }
        if (name === 'textquotedblleft') {
          out += '“';
          i = pos;
          continue;
        }
        if (name === 'textquotedblright') {
          out += '”';
          i = pos;
          continue;
        }
        if (name === 'textbackslash') {
          out += '\\';
          i = pos;
          continue;
        }
        if (name === 'newline') {
          out += '<br>';
          i = pos;
          continue;
        }
        if (name === 'ensuremath') {
          const { g, next } = this.braceArg(pos, end);
          if (g) out += this.renderMath(s.slice(g.start, g.contentEnd), false, i);
          i = next;
          continue;
        }

        if (SWITCH_NOOP.has(name)) {
          i = this.skipCmdArgs(pos, end, 0, 1);
          continue;
        }

        if (CONSUME_ONE_BRACE.has(name)) {
          i = this.skipCmdArgs(pos, end, 1, 1);
          continue;
        }

        if (name === 'newcommand' || name === 'renewcommand' || name === 'providecommand') {
          i = this.skipCmdArgs(pos, end, 2, 1);
          continue;
        }
        if (name === 'def') {
          let p = skipWs(s, pos, end);
          const inner = this.cmdAt(p, end);
          if (inner) p = inner.after;
          i = this.skipCmdArgs(p, end, 1, 0);
          continue;
        }
        if (name === 'documentclass' || name === 'usepackage' || name === 'input' || name === 'include') {
          i = this.skipCmdArgs(pos, end, 2, 1);
          continue;
        }
        if (name === 'hline' || name === 'toprule' || name === 'midrule' || name === 'bottomrule') {
          i = pos;
          continue;
        }
        if (name === 'cline') {
          i = this.skipCmdArgs(pos, end, 1, 0);
          continue;
        }
        if (name === 'newpage' || name === 'clearpage') {
          i = pos;
          continue;
        }
        if (name === 'tableofcontents') {
          i = pos;
          continue;
        }

        // Unknown command: warn and show the command name, keep any argument text.
        this.diag('warning', i, `Unknown command \\${name}`);
        {
          let p = this.skipCmdArgs(pos, end, 0, 1);
          const { g, next } = this.braceArg(p, end);
          let inner = '';
          if (g) {
            inner = this.parseInlineNested(g.start, g.contentEnd);
            p = next;
          }
          out += `<span class="latex-unsupported">${escapeHtml('\\' + name)}</span>${inner}`;
          i = Math.max(p, pos);
        }
        continue;
      }

      out += escapeHtml(ch);
      i++;
    }
    return { html: out, next: i };
  }

  /* ----- blocks ----- */

  private parseSection(cmd: Cmd, pos: number, end: number): { html: string; next: number } {
    const level = SECTION_LEVELS[cmd.name] as 1 | 2 | 3;
    const p = this.skipCmdArgs(pos, end, 0, 1);
    const { g, next } = this.braceArg(p, end);
    const titlePlain = g ? collapseWs(this.plainRange({ start: g.start, end: g.contentEnd })) : '';
    const line = this.lineFromCmdPos(pos);
    this.headings.push({ level, title: titlePlain, line });
    const inner = g ? this.parseInlineNested(g.start, g.contentEnd) : '';
    const tag = level === 1 ? 'h2' : level === 2 ? 'h3' : 'h4';
    const cls = level === 1 ? 'latex-section' : level === 2 ? 'latex-subsection' : 'latex-subsubsection';
    return { html: `<${tag} class="${cls}">${inner.trim()}</${tag}>`, next: Math.max(next, p) };
  }

  // Line of the command name just parsed: pos is just after the name, so scan back.
  private lineFromCmdPos(afterName: number): number {
    // afterName points past "\section" (and optional *); the backslash is a few chars back.
    let p = afterName;
    if (this.src[p - 1] === '*') p--;
    while (p > 0 && isLetter(this.src[p - 1])) p--;
    // p is now just after the backslash.
    return this.line(Math.max(0, p - 1));
  }

  parseBlocks(start: number, end: number): string {
    const s = this.src;
    const out: string[] = [];
    let i = start;
    while (i < end) {
      i = skipWs(s, i, end);
      if (i >= end) break;

      // Display math at block level.
      if (this.isDisplayMathOpen(i)) {
        const m = this.parseMathAt(i, end, end);
        if (m) {
          out.push(m.html);
          i = Math.max(m.next, i + 1);
          continue;
        }
      }

      const cmd = this.cmdAt(i, end);
      if (cmd) {
        if (cmd.name === 'begin') {
          const r = this.renderEnvironment(i, cmd.after, end);
          if (r.html.trim()) out.push(r.html);
          i = Math.max(r.next, i + 1);
          continue;
        }
        if (cmd.name === 'end') {
          const { g, next } = this.braceArg(cmd.after, end);
          const envName = g ? s.slice(g.start, g.contentEnd).trim() : '';
          this.diag('error', i, `Unexpected \\end{${envName}}`);
          i = Math.max(next, i + 1);
          continue;
        }
        if (cmd.name in SECTION_LEVELS) {
          const r = this.parseSection(cmd, cmd.after, end);
          if (r.html.trim()) out.push(r.html);
          i = r.next;
          continue;
        }
        if (cmd.name === 'maketitle') {
          const h = this.titleBlock();
          if (h) out.push(h);
          i = cmd.after;
          continue;
        }
        if (cmd.name === 'caption') {
          const { g, next } = this.braceArg(cmd.after, end);
          const inner = g ? this.parseInlineNested(g.start, g.contentEnd) : '';
          out.push(`<p class="latex-caption">${inner.trim()}</p>`);
          i = Math.max(next, cmd.after);
          continue;
        }
        if (cmd.name === 'newpage' || cmd.name === 'clearpage') {
          i = this.skipCmdArgs(cmd.after, end, 0, 1);
          continue;
        }
        if (cmd.name === 'paragraph' || cmd.name === 'subparagraph') {
          const p = this.skipCmdArgs(cmd.after, end, 0, 1);
          const { g, next } = this.braceArg(p, end);
          const head = g ? this.parseInlineNested(g.start, g.contentEnd) : '';
          let rest = '';
          let after = Math.max(next, p);
          if (after < end && this.blankLineAt(skipWs(s, after, end), end) === -1) {
            const res = this.parseInline(after, end, 'block');
            rest = res.html.trim();
            after = res.next;
          }
          out.push(`<p><strong>${head.trim()}</strong>${rest ? ' ' + rest : ''}</p>`);
          i = after;
          continue;
        }
      }

      // Ordinary paragraph: inline content up to a blank line or block trigger.
      const res = this.parseInline(i, end, 'block');
      const html = res.html.trim();
      if (html) out.push(`<p>${html}</p>`);
      i = res.next > i ? res.next : i + 1;
    }
    return out.join('');
  }
}

/* ---------------- compile ---------------- */

function finalizeDiagnostics(diags: LatexDiagnostic[]): LatexDiagnostic[] {
  const seen = new Set<string>();
  const uniq: LatexDiagnostic[] = [];
  for (const d of diags) {
    const key = `${d.severity}|${d.line}|${d.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    uniq.push(d);
  }
  uniq.sort((a, b) => a.line - b.line || (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1));
  return uniq;
}

function compileInner(source: string): LatexCompileResult {
  const stripped = stripComments(source);
  const lineAt = makeLineIndex(stripped);
  const diags: LatexDiagnostic[] = [];
  braceDiagnostics(stripped, lineAt, diags);

  const beginToken = '\\begin{document}';
  const beginIdx = stripped.indexOf(beginToken);
  let bodyStart = 0;
  let bodyEnd = stripped.length;
  let preamble = stripped;
  if (beginIdx === -1) {
    diags.push({
      severity: 'warning',
      line: 1,
      message: 'Missing \\begin{document}; rendering whole source as body',
    });
  } else {
    preamble = stripped.slice(0, beginIdx);
    bodyStart = beginIdx + beginToken.length;
    const endIdx = stripped.indexOf('\\end{document}', bodyStart);
    if (endIdx === -1) {
      diags.push({
        severity: 'warning',
        line: lineAt(stripped.length),
        message: 'Missing \\end{document}',
      });
      bodyEnd = stripped.length;
    } else {
      bodyEnd = endIdx;
    }
  }

  const meta = extractMeta(preamble);
  const body = stripped.slice(bodyStart, bodyEnd);
  const parser = new Parser(body, bodyStart, lineAt, meta, diags);
  let html = parser.parseBlocks(0, body.length);

  const hasMakTitle = /\\maketitle(?![a-zA-Z@])/.test(body);
  if (!hasMakTitle && !parser.titleEmitted && (meta.title || meta.author || meta.date)) {
    html = parser.titleBlock() + html;
  }

  if (parser.footnotes.length > 0) {
    const notes = parser.footnotes
      .map((n, idx) => `<p class="latex-footnote" id="fn-${idx + 1}"><sup>${idx + 1}</sup> ${n}</p>`)
      .join('');
    html += `<section class="latex-footnotes">${notes}</section>`;
  }

  const plain = plainifyString(body);
  const words = plain.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t)).length;

  return {
    html,
    headings: parser.headings,
    diagnostics: finalizeDiagnostics(diags),
    stats: {
      words,
      chars: source.length,
      lines: source.split('\n').length,
      math: parser.mathCount,
    },
    meta,
  };
}

export function compileLatex(source: string): LatexCompileResult {
  const src = typeof source === 'string' ? source : String(source ?? '');
  try {
    return compileInner(src);
  } catch {
    const lineCount = src.split('\n').length;
    return {
      html: src.trim() ? `<p>${escapeHtml(src)}</p>` : '',
      headings: [],
      diagnostics: [
        { severity: 'error', line: 1, message: 'Failed to compile document' },
      ],
      stats: { words: 0, chars: src.length, lines: lineCount, math: 0 },
      meta: { title: '', author: '', date: '', documentClass: '' },
    };
  }
}
