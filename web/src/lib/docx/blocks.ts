export type Run = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  code?: boolean;
  link?: string;
};

export type Block =
  | { kind: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; runs: Run[] }
  | { kind: 'paragraph'; runs: Run[] }
  | { kind: 'quote'; runs: Run[] }
  | { kind: 'list'; ordered: boolean; items: Run[][] }
  | { kind: 'code'; text: string; language?: string }
  | { kind: 'table'; rows: string[][] }
  | { kind: 'rule' };

export type DocDocument = {
  blocks: Block[];
  title?: string;
  author?: string;
};

const XML_NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

export function decodeXmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    return XML_NAMED[entity.toLowerCase()] ?? whole;
  });
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Links are written only when the scheme is safe to hand to a browser. */
export function safeHref(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^(https?:|mailto:)/i.test(trimmed)) return trimmed;
  return null;
}

export function plainText(runs: readonly Run[]): string {
  return runs.map((run) => run.text).join('');
}

/** Adjacent runs with identical flags collapse so output carries no seams. */
export function mergeRuns(runs: Run[]): Run[] {
  const merged: Run[] = [];
  for (const run of runs) {
    if (run.text.length === 0) continue;
    const previous = merged[merged.length - 1];
    if (
      previous &&
      previous.bold === run.bold &&
      previous.italic === run.italic &&
      previous.strike === run.strike &&
      previous.code === run.code &&
      previous.link === run.link
    ) {
      previous.text += run.text;
      continue;
    }
    merged.push({ ...run });
  }
  return merged;
}

export function countWords(blocks: readonly Block[]): number {
  let text = '';
  for (const block of blocks) {
    if (block.kind === 'heading' || block.kind === 'paragraph' || block.kind === 'quote') text += ` ${plainText(block.runs)}`;
    if (block.kind === 'list') text += ` ${block.items.map((item) => plainText(item)).join(' ')}`;
    if (block.kind === 'code') text += ` ${block.text}`;
    if (block.kind === 'table') text += ` ${block.rows.flat().join(' ')}`;
  }
  return text.trim().length === 0 ? 0 : text.trim().split(/\s+/).length;
}

export function isEmptyDocument(blocks: readonly Block[]): boolean {
  return blocks.every((block) => {
    if (block.kind === 'rule') return false;
    if (block.kind === 'code') return block.text.trim().length === 0;
    if (block.kind === 'table') return block.rows.every((row) => row.every((cell) => cell.trim().length === 0));
    if (block.kind === 'list') return block.items.every((item) => plainText(item).trim().length === 0);
    return plainText(block.runs).trim().length === 0;
  });
}
