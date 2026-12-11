export type RangeResult =
  | { ok: true; groups: number[][] }
  | { ok: false; message: string };

/**
 * Parses "1-3, 5, 8-" against a real page count. Every returned group is
 * ascending and deduplicated; an empty group is never returned.
 */
export function parseRanges(text: string, pageCount: number): RangeResult {
  if (pageCount < 1) return { ok: false, message: 'There are no pages to pick.' };
  const source = text.trim();
  if (source.length === 0) return { ok: false, message: 'Name at least one page or range, such as 1-3 or 5.' };

  const groups: number[][] = [];
  for (const rawPart of source.split(',')) {
    const part = rawPart.trim();
    if (part.length === 0) continue;

    const match = /^(\d+)\s*(?:-\s*(\d+)?)?$/.exec(part);
    if (!match) {
      return { ok: false, message: `“${part}” is not a page number or range. Use numbers and dashes, such as 2-4.` };
    }

    const start = Number(match[1]);
    const hasDash = part.includes('-');
    const end = hasDash ? (match[2] === undefined ? pageCount : Number(match[2])) : start;

    if (start < 1 || end < 1) {
      return { ok: false, message: 'Page numbers start at 1.' };
    }
    if (start > pageCount || end > pageCount) {
      return { ok: false, message: `The document has ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}; ${part} goes past the end.` };
    }
    if (end < start) {
      return { ok: false, message: `“${part}” runs backwards. Put the lower page first.` };
    }

    const group: number[] = [];
    for (let page = start; page <= end; page += 1) group.push(page);
    groups.push(group);
  }

  if (groups.length === 0) return { ok: false, message: 'Name at least one page or range, such as 1-3 or 5.' };
  return { ok: true, groups };
}

/** One PDF: every named page, in the order written, with repeats removed. */
export function selectedPages(text: string, pageCount: number): { pages: number[] } | { message: string } {
  const parsed = parseRanges(text, pageCount);
  if (!parsed.ok) return { message: parsed.message };
  const seen = new Set<number>();
  const pages: number[] = [];
  for (const group of parsed.groups) {
    for (const page of group) {
      if (seen.has(page)) continue;
      seen.add(page);
      pages.push(page);
    }
  }
  return { pages };
}

export function chunkPages(pageCount: number, size: number): number[][] {
  if (!Number.isInteger(size) || size < 1) return [];
  const chunks: number[][] = [];
  for (let start = 1; start <= pageCount; start += size) {
    const chunk: number[] = [];
    for (let page = start; page <= Math.min(pageCount, start + size - 1); page += 1) chunk.push(page);
    chunks.push(chunk);
  }
  return chunks;
}

/** "1-3, 5" for labels, collapsing consecutive runs. */
export function describePages(pages: readonly number[]): string {
  if (pages.length === 0) return 'none';
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const parts: string[] = [];
  let start = sorted[0]!;
  let previous = start;
  for (let index = 1; index <= sorted.length; index += 1) {
    const page = sorted[index];
    if (page !== undefined && page === previous + 1) {
      previous = page;
      continue;
    }
    parts.push(start === previous ? String(start) : `${start}-${previous}`);
    if (page !== undefined) {
      start = page;
      previous = page;
    }
  }
  return parts.join(', ');
}

export function pageCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'page' : 'pages'}`;
}
