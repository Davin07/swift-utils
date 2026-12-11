import { unzipSync } from 'fflate';
import {
  decodeXmlEntities,
  mergeRuns,
  safeHref,
  type Block,
  type DocDocument,
  type Run,
} from './blocks';

const DOCX_MAIN = 'word/document.xml';

function decode(bytes: Uint8Array): string {
  return new TextDecoder('utf-8').decode(bytes);
}

function attribute(tag: string, name: string): string | undefined {
  const match = new RegExp(`${name}="([^"]*)"`).exec(tag);
  return match?.[1];
}

function tagValue(xml: string, name: string): string | undefined {
  const match = new RegExp(`<w:${name}\\b[^>]*w:val="([^"]*)"`).exec(xml);
  return match?.[1];
}

function headingLevel(style: string | undefined): 1 | 2 | 3 | 4 | 5 | 6 | null {
  if (!style) return null;
  const match = /^(?:heading|Heading)\s*([1-6])$/.exec(style);
  if (match) return Number(match[1]) as 1 | 2 | 3 | 4 | 5 | 6;
  if (/^title$/i.test(style)) return 1;
  return null;
}

function flagIsOff(value: string | undefined): boolean {
  return value === '0' || value === 'false' || value === 'none';
}

function runProperties(raw: string): Omit<Run, 'text' | 'link'> {
  const rPr = /<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>/.exec(raw)?.[1] ?? '';
  return {
    bold: /<w:b\b[^>]*\/?>/.test(rPr) && !flagIsOff(tagValue(rPr, 'b')),
    italic: /<w:i\b[^>]*\/?>/.test(rPr) && !flagIsOff(tagValue(rPr, 'i')),
    strike: /<w:strike\b[^>]*\/?>/.test(rPr) && !flagIsOff(tagValue(rPr, 'strike')),
    code: /w:ascii="(?:Courier New|Consolas|Courier)"/i.test(rPr),
  };
}

function runText(raw: string): string {
  let text = '';
  const pattern = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/?>|<w:br\b[^>]*\/?>/g;
  for (const match of raw.matchAll(pattern)) {
    if (match[1] !== undefined) text += decodeXmlEntities(match[1]);
    else if (match[0].startsWith('<w:tab')) text += '\t';
    else text += ' ';
  }
  return text;
}

type Relationships = Map<string, string>;

function readRelationships(files: Record<string, Uint8Array>): Relationships {
  const raw = files['word/_rels/document.xml.rels'];
  if (!raw) return new Map();
  const rels: Relationships = new Map();
  for (const match of decode(raw).matchAll(/<Relationship\b[^>]*\/?>/g)) {
    const id = attribute(match[0], 'Id');
    const target = attribute(match[0], 'Target');
    if (id && target) rels.set(id, decodeXmlEntities(target));
  }
  return rels;
}

function readNumbering(files: Record<string, Uint8Array>): Map<string, 'bullet' | 'ordered'> {
  const raw = files['word/numbering.xml'];
  const formats: Map<string, 'bullet' | 'ordered'> = new Map();
  if (!raw) return formats;
  const xml = decode(raw);

  const abstractFormats = new Map<string, 'bullet' | 'ordered'>();
  for (const match of xml.matchAll(/<w:abstractNum\b[^>]*w:abstractNumId="([^"]+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g)) {
    const id = match[1];
    const body = match[2] ?? '';
    const level = /<w:lvl\b[^>]*w:ilvl="0"[^>]*>([\s\S]*?)<\/w:lvl>/.exec(body)?.[1] ?? '';
    const format = tagValue(level, 'numFmt');
    if (id) abstractFormats.set(id, format === 'bullet' ? 'bullet' : 'ordered');
  }

  for (const match of xml.matchAll(/<w:num\b[^>]*w:numId="([^"]+)"[^>]*>([\s\S]*?)<\/w:num>/g)) {
    const numId = match[1];
    const abstractId = /<w:abstractNumId\b[^>]*w:val="([^"]+)"/.exec(match[2] ?? '')?.[1];
    if (numId) formats.set(numId, (abstractId && abstractFormats.get(abstractId)) || 'bullet');
  }
  return formats;
}

function inlineRuns(xml: string, rels: Relationships): Run[] {
  const runs: Run[] = [];
  const pattern = /<w:hyperlink\b[^>]*>([\s\S]*?)<\/w:hyperlink>|<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g;

  for (const match of xml.matchAll(pattern)) {
    if (match[1] !== undefined) {
      const opening = /<w:hyperlink\b[^>]*>/.exec(match[0])?.[0] ?? '';
      const relId = attribute(opening, 'r:id');
      const href = relId ? safeHref(rels.get(relId)) : null;
      for (const run of inlineRuns(match[1], rels)) {
        runs.push(href ? { ...run, link: href } : run);
      }
      continue;
    }

    const raw = match[2] ?? '';
    const text = runText(raw);
    if (text.length === 0) continue;
    runs.push({ ...runProperties(raw), text });
  }

  return mergeRuns(runs);
}

function cellText(xml: string): string {
  const paragraphs: string[] = [];
  for (const match of xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)) {
    const text = inlineRuns(match[1] ?? '', new Map())
      .map((run) => run.text)
      .join('');
    if (text.trim().length > 0) paragraphs.push(text.trim());
  }
  return paragraphs.join(' ');
}

function tableRows(xml: string): string[][] {
  const rows: string[][] = [];
  for (const row of xml.matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g)) {
    const cells: string[] = [];
    for (const cell of (row[1] ?? '').matchAll(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g)) {
      cells.push(cellText(cell[1] ?? ''));
    }
    if (cells.length > 0) rows.push(cells);
  }
  return rows;
}

type PendingList = { ordered: boolean; items: Run[][] };

function flushList(blocks: Block[], pending: PendingList | null): null {
  if (pending && pending.items.length > 0) {
    blocks.push({ kind: 'list', ordered: pending.ordered, items: pending.items });
  }
  return null;
}

export type ParsedPackage = { document: DocDocument };

/** Pure package reader so the OOXML mapping can be unit tested without a zip. */
export function parseDocxPackage(files: Record<string, Uint8Array>): ParsedPackage {
  const main = files[DOCX_MAIN];
  if (!main) throw new Error('That .docx has no word/document.xml. It may be damaged or not a Word document.');

  const xml = decode(main);
  const body = /<w:body\b[^>]*>([\s\S]*?)<\/w:body>/.exec(xml)?.[1] ?? xml;
  const rels = readRelationships(files);
  const numbering = readNumbering(files);
  const blocks: Block[] = [];
  let pending: PendingList | null = null;

  for (const match of body.matchAll(/<w:tbl\b[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>/g)) {
    const token = match[0];

    if (token.startsWith('<w:tbl')) {
      pending = flushList(blocks, pending);
      const rows = tableRows(token);
      if (rows.length > 0) blocks.push({ kind: 'table', rows });
      continue;
    }

    const style = /<w:pStyle\b[^>]*w:val="([^"]*)"/.exec(token)?.[1];
    const level = headingLevel(style);
    const runs = inlineRuns(token, rels);
    const hasNumbering = /<w:numPr\b/.test(token);
    const numId = /<w:numId\b[^>]*w:val="([^"]*)"/.exec(token)?.[1];
    const ordered = numbering.get(numId ?? '') === 'ordered';

    if (hasNumbering) {
      if (pending && pending.ordered !== ordered) pending = flushList(blocks, pending);
      pending ??= { ordered, items: [] };
      if (runs.length > 0) pending.items.push(runs);
      continue;
    }

    pending = flushList(blocks, pending);

    if (runs.length === 0) continue;
    if (level) blocks.push({ kind: 'heading', level, runs });
    else if (/^quote$/i.test(style ?? '')) blocks.push({ kind: 'quote', runs });
    else blocks.push({ kind: 'paragraph', runs });
  }

  flushList(blocks, pending);

  const core = files['docProps/core.xml'];
  const coreXml = core ? decode(core) : '';
  const title = coreXml ? decodeXmlEntities(/<dc:title>([\s\S]*?)<\/dc:title>/.exec(coreXml)?.[1] ?? '') : '';
  const author = coreXml ? decodeXmlEntities(/<dc:creator>([\s\S]*?)<\/dc:creator>/.exec(coreXml)?.[1] ?? '') : '';

  return {
    document: {
      blocks,
      title: title.trim() || undefined,
      author: author.trim() || undefined,
    },
  };
}

export function readDocx(bytes: Uint8Array): ParsedPackage {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new Error('That .docx could not be unzipped. It may be damaged or renamed.');
  }
  return parseDocxPackage(files);
}
