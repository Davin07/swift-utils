import { mergeRuns, safeHref, type Block, type Run } from './blocks';

function inlineFrom(node: Node, inherited: Omit<Run, 'text'>): Run[] {
  if (node.nodeType === Node.TEXT_NODE) {
    return [{ ...inherited, text: node.textContent ?? '' }];
  }
  if (!(node instanceof Element)) return [];

  const tag = node.tagName.toLowerCase();
  if (tag === 'br') return [{ ...inherited, text: ' ' }];

  const style: Omit<Run, 'text'> = { ...inherited };
  if (tag === 'strong' || tag === 'b') style.bold = true;
  if (tag === 'em' || tag === 'i') style.italic = true;
  if (tag === 's' || tag === 'strike' || tag === 'del') style.strike = true;
  if (tag === 'code') style.code = true;
  if (tag === 'a') {
    const href = safeHref(node.getAttribute('href') ?? undefined);
    if (href) style.link = href;
  }

  const runs: Run[] = [];
  for (const child of node.childNodes) runs.push(...inlineFrom(child, style));
  return mergeRuns(runs);
}

function trimRuns(runs: Run[]): Run[] {
  const trimmed = runs.map((run) => ({ ...run }));
  while (trimmed.length > 0) {
    const first = trimmed[0]!;
    first.text = first.text.replace(/^[ \t\n\r]+/, '');
    if (first.text.length > 0) break;
    trimmed.shift();
  }
  while (trimmed.length > 0) {
    const last = trimmed[trimmed.length - 1]!;
    last.text = last.text.replace(/[ \t\n\r]+$/, '');
    if (last.text.length > 0) break;
    trimmed.pop();
  }
  return trimmed;
}

function runsOf(element: Element): Run[] {
  const runs: Run[] = [];
  for (const child of element.childNodes) runs.push(...inlineFrom(child, {}));
  return trimRuns(mergeRuns(runs));
}

function tableOf(element: Element): Block | null {
  const rows: string[][] = [];
  for (const row of element.querySelectorAll('tr')) {
    const cells: string[] = [];
    for (const cell of row.querySelectorAll(':scope > th, :scope > td')) {
      cells.push((cell.textContent ?? '').replace(/\s+/g, ' ').trim());
    }
    if (cells.length > 0) rows.push(cells);
  }
  return rows.length > 0 ? { kind: 'table', rows } : null;
}

const SKIP: Record<string, true> = {
  script: true,
  style: true,
  template: true,
  head: true,
  meta: true,
  link: true,
};

function visit(parent: Element, blocks: Block[]): void {
  let pendingInline: Node[] = [];

  const flushInline = () => {
    if (pendingInline.length === 0) return;
    const runs: Run[] = [];
    for (const node of pendingInline) runs.push(...inlineFrom(node, {}));
    const trimmed = trimRuns(mergeRuns(runs));
    if (trimmed.length > 0) blocks.push({ kind: 'paragraph', runs: trimmed });
    pendingInline = [];
  };

  for (const child of parent.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      if ((child.textContent ?? '').trim().length > 0) pendingInline.push(child);
      continue;
    }
    if (!(child instanceof Element)) continue;

    const tag = child.tagName.toLowerCase();
    if (SKIP[tag]) continue;

    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') {
      flushInline();
      blocks.push({ kind: 'heading', level: Number(tag[1]) as 1 | 2 | 3 | 4 | 5 | 6, runs: runsOf(child) });
      continue;
    }

    if (tag === 'p') {
      flushInline();
      const runs = runsOf(child);
      if (runs.length > 0) blocks.push({ kind: 'paragraph', runs });
      continue;
    }

    if (tag === 'ul' || tag === 'ol') {
      flushInline();
      const items: Run[][] = [];
      for (const item of child.querySelectorAll(':scope > li')) {
        const runs = runsOf(item);
        if (runs.length > 0) items.push(runs);
      }
      if (items.length > 0) blocks.push({ kind: 'list', ordered: tag === 'ol', items });
      continue;
    }

    if (tag === 'blockquote') {
      flushInline();
      const runs = runsOf(child);
      if (runs.length > 0) blocks.push({ kind: 'quote', runs });
      continue;
    }

    if (tag === 'pre') {
      flushInline();
      blocks.push({ kind: 'code', text: (child.textContent ?? '').replace(/\n+$/, '') });
      continue;
    }

    if (tag === 'table') {
      flushInline();
      const table = tableOf(child);
      if (table) blocks.push(table);
      continue;
    }

    if (tag === 'hr') {
      flushInline();
      blocks.push({ kind: 'rule' });
      continue;
    }

    if (tag === 'li') {
      flushInline();
      const runs = runsOf(child);
      if (runs.length > 0) blocks.push({ kind: 'paragraph', runs });
      continue;
    }

    if (tag === 'div' || tag === 'section' || tag === 'article' || tag === 'main' || tag === 'header' || tag === 'footer' || tag === 'body') {
      flushInline();
      visit(child, blocks);
      continue;
    }

    pendingInline.push(child);
  }

  flushInline();
}

/**
 * Reads semantic HTML in the browser. Only the tags listed above are mapped;
 * CSS, scripts, images and layout are deliberately dropped.
 */
export function htmlToBlocks(html: string): Block[] {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const blocks: Block[] = [];
  visit(parsed.body, blocks);
  return blocks;
}
