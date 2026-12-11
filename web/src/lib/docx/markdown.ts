import { mergeRuns, type Block, type Run } from './blocks';

const INLINE = /(\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\)|\\.)/g;

/** Inline Markdown: bold, italic, code, links and backslash escapes. */
export function parseInline(text: string): Run[] {
  const runs: Run[] = [];
  let cursor = 0;

  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > cursor) runs.push({ text: text.slice(cursor, index) });
    const token = match[0];
    cursor = index + token.length;

    if (token.startsWith('\\')) {
      runs.push({ text: token.slice(1) });
    } else if (token.startsWith('**') || token.startsWith('__')) {
      runs.push({ text: token.slice(2, -2), bold: true });
    } else if (token.startsWith('`')) {
      runs.push({ text: token.slice(1, -1), code: true });
    } else if (token.startsWith('[')) {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
      if (!link) runs.push({ text: token });
      else runs.push({ text: link[1] ?? '', link: link[2] });
    } else {
      runs.push({ text: token.slice(1, -1), italic: true });
    }
  }

  if (cursor < text.length) runs.push({ text: text.slice(cursor) });
  return mergeRuns(runs);
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells: string[] = [];
  let current = '';
  let escaped = false;
  for (const character of trimmed) {
    if (escaped) {
      current += character;
      escaped = false;
      continue;
    }
    if (character === '\\') {
      escaped = true;
      continue;
    }
    if (character === '|') {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += character;
  }
  cells.push(current.trim());
  return cells;
}

function isTableSeparator(line: string): boolean {
  return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line);
}

const BLOCK_START =
  /^(#{1,6}\s|>\s?|\s*[-*+]\s+|\s*\d+[.)]\s+|```|---+\s*$|\*\*\*\s*$|___+\s*$|\s*\|)/;

/**
 * A small, predictable Markdown reader: headings, paragraphs, lists,
 * blockquotes, fenced code, tables and rules. Inline HTML is not evaluated.
 */
export function markdownToBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? '';

    if (line.trim().length === 0) {
      index += 1;
      continue;
    }

    const fence = /^\s*```\s*([\w-]+)?\s*$/.exec(line);
    if (fence) {
      const language = fence[1];
      const body: string[] = [];
      index += 1;
      while (index < lines.length && !/^\s*```\s*$/.test(lines[index] ?? '')) {
        body.push(lines[index] ?? '');
        index += 1;
      }
      index += 1;
      blocks.push({ kind: 'code', text: body.join('\n'), language });
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push({
        kind: 'heading',
        level: heading[1]!.length as 1 | 2 | 3 | 4 | 5 | 6,
        runs: parseInline(heading[2] ?? ''),
      });
      index += 1;
      continue;
    }

    if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) {
      blocks.push({ kind: 'rule' });
      index += 1;
      continue;
    }

    if (/^\s*>/.test(line)) {
      const quoted: string[] = [];
      while (index < lines.length && /^\s*>/.test(lines[index] ?? '')) {
        quoted.push((lines[index] ?? '').replace(/^\s*>\s?/, ''));
        index += 1;
      }
      blocks.push({ kind: 'quote', runs: parseInline(quoted.join(' ')) });
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items: Run[][] = [];
      const itemPattern = ordered ? /^\s*\d+[.)]\s+(.*)$/ : /^\s*[-*+]\s+(.*)$/;
      while (index < lines.length) {
        const currentLine = lines[index] ?? '';
        const item = itemPattern.exec(currentLine);
        if (item) {
          items.push(parseInline(item[1] ?? ''));
          index += 1;
          continue;
        }
        if (currentLine.trim().length === 0) break;
        // A wrapped list item continues the previous line.
        if (!BLOCK_START.test(currentLine) && items.length > 0) {
          items[items.length - 1]!.push({ text: ` ${currentLine.trim()}` });
          index += 1;
          continue;
        }
        break;
      }
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }

    if (line.includes('|') && isTableSeparator(lines[index + 1] ?? '')) {
      const rows: string[][] = [splitTableRow(line)];
      index += 2;
      while (index < lines.length && (lines[index] ?? '').includes('|') && (lines[index] ?? '').trim().length > 0) {
        rows.push(splitTableRow(lines[index] ?? ''));
        index += 1;
      }
      blocks.push({ kind: 'table', rows });
      continue;
    }

    const paragraph: string[] = [line.trim()];
    index += 1;
    while (index < lines.length) {
      const currentLine = lines[index] ?? '';
      if (currentLine.trim().length === 0 || BLOCK_START.test(currentLine)) break;
      paragraph.push(currentLine.trim());
      index += 1;
    }
    blocks.push({ kind: 'paragraph', runs: parseInline(paragraph.join(' ')) });
  }

  return blocks;
}
