import { zipSync } from 'fflate';
import { escapeXml, safeHref, type Block, type Run } from './blocks';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

type DocumentXml = {
  xml: string;
  hyperlinks: { id: string; target: string }[];
  lists: { id: number; ordered: boolean }[];
};

function runXml(run: Run, relId: string | undefined): string {
  const props: string[] = [];
  if (run.code) props.push('<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/>');
  if (run.bold) props.push('<w:b/>');
  if (run.italic) props.push('<w:i/>');
  if (run.strike) props.push('<w:strike/>');
  const rPr = props.length > 0 ? `<w:rPr>${props.join('')}</w:rPr>` : '';
  const text = run.text
    .split('\n')
    .map((line, index) => `${index > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeXml(line)}</w:t>`)
    .join('');
  const inner = `<w:r>${rPr}${text}</w:r>`;
  return relId ? `<w:hyperlink r:id="${relId}">${inner}</w:hyperlink>` : inner;
}

function paragraphXml(
  runs: Run[],
  options: { style?: string; listId?: number } = {},
  linkId: (target: string) => string,
): string {
  const props: string[] = [];
  if (options.style) props.push(`<w:pStyle w:val="${options.style}"/>`);
  if (options.listId) {
    props.push(`<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${options.listId}"/></w:numPr>`);
  }
  const pPr = props.length > 0 ? `<w:pPr>${props.join('')}</w:pPr>` : '';
  const body = runs
    .map((run) => {
      const href = safeHref(run.link);
      return runXml(run, href ? linkId(href) : undefined);
    })
    .join('');
  return `<w:p>${pPr}${body}</w:p>`;
}

const TABLE_BORDERS =
  '<w:tblBorders>' +
  ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="B8B2A5"/>`)
    .join('') +
  '</w:tblBorders>';

function tableXml(rows: string[][]): string {
  const width = Math.max(1, ...rows.map((row) => row.length));
  const columnWidth = Math.floor(9000 / width);
  const body = rows
    .map(
      (row) =>
        `<w:tr>${Array.from({ length: width }, (_, index) => {
          const cell = escapeXml(row[index] ?? '');
          return `<w:tc><w:tcPr><w:tcW w:w="${columnWidth}" w:type="dxa"/></w:tcPr><w:p><w:r><w:t xml:space="preserve">${cell}</w:t></w:r></w:p></w:tc>`;
        }).join('')}</w:tr>`,
    )
    .join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/>${TABLE_BORDERS}</w:tblPr>${body}</w:tbl>`;
}

function documentXml(blocks: readonly Block[]): DocumentXml {
  const parts: string[] = [];
  const hyperlinks: { id: string; target: string }[] = [];
  const lists: { id: number; ordered: boolean }[] = [];
  const ids = new Map<string, string>();
  let nextLink = 1;

  const linkId = (target: string): string => {
    const existing = ids.get(target);
    if (existing) return existing;
    const id = `rIdLink${nextLink}`;
    nextLink += 1;
    ids.set(target, id);
    hyperlinks.push({ id, target });
    return id;
  };

  for (const block of blocks) {
    switch (block.kind) {
      case 'heading':
        parts.push(paragraphXml(block.runs, { style: `Heading${block.level}` }, linkId));
        break;
      case 'paragraph':
        parts.push(paragraphXml(block.runs, {}, linkId));
        break;
      case 'quote':
        parts.push(paragraphXml(block.runs, { style: 'Quote' }, linkId));
        break;
      case 'list': {
        const listId = lists.length + 1;
        lists.push({ id: listId, ordered: block.ordered });
        for (const item of block.items) {
          parts.push(paragraphXml(item, { listId }, linkId));
        }
        break;
      }
      case 'code':
        parts.push(
          paragraphXml([{ text: block.text.trimEnd(), code: true }], { style: 'Code' }, linkId),
        );
        break;
      case 'table':
        parts.push(tableXml(block.rows));
        break;
      case 'rule':
        parts.push('<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="B8B2A5"/></w:pBdr></w:pPr></w:p>');
        break;
    }
  }

  return {
    xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${W_NS}" xmlns:r="${R_NS}"><w:body>${parts.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    hyperlinks,
    lists,
  };
}

function stylesXml(): string {
  const headings = [1, 2, 3, 4, 5, 6]
    .map(
      (level) =>
        `<w:style w:type="paragraph" w:styleId="Heading${level}"><w:name w:val="heading ${level}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="${360 - level * 30}" w:after="120"/><w:outlineLvl w:val="${level - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${Math.max(24, 36 - level * 2)}"/></w:rPr></w:style>`,
    )
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${W_NS}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${headings}<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="720"/><w:pBdr><w:left w:val="single" w:sz="12" w:space="8" w:color="C0BAB0"/></w:pBdr></w:pPr><w:rPr><w:i/><w:color w:val="55524A"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F2EFE7"/><w:ind w:left="240"/></w:pPr><w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/><w:sz w:val="20"/></w:rPr></w:style></w:styles>`;
}

function numberingXml(lists: readonly { id: number; ordered: boolean }[]): string {
  const nums = lists
    .map((list) => `<w:num w:numId="${list.id}"><w:abstractNumId w:val="${list.ordered ? 0 : 1}"/></w:num>`)
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="${W_NS}"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>${nums}</w:numbering>`;
}

function relationshipsXml(hyperlinks: DocumentXml['hyperlinks'], listCount: number): string {
  const base = [
    `<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
    listCount > 0
      ? `<Relationship Id="rIdNumbering" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>`
      : '',
    ...hyperlinks.map(
      (link) =>
        `<Relationship Id="${link.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escapeXml(link.target)}" TargetMode="External"/>`,
    ),
  ].join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${REL_NS}">${base}</Relationships>`;
}

function contentTypesXml(hasLists: boolean): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>${hasLists ? '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' : ''}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;
}

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${REL_NS}"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`;

function coreXml(now: Date): string {
  const stamp = now.toISOString();
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>SwiftUtils</dc:creator><cp:lastModifiedBy>SwiftUtils</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${stamp}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${stamp}</dcterms:modified></cp:coreProperties>`;
}

const APP_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>SwiftUtils</Application></Properties>`;

export function docxBytes(blocks: readonly Block[], options: { now?: Date } = {}): Uint8Array {
  const document = documentXml(blocks);
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': new TextEncoder().encode(contentTypesXml(document.lists.length > 0)),
    '_rels/.rels': new TextEncoder().encode(ROOT_RELS),
    'word/document.xml': new TextEncoder().encode(document.xml),
    'word/_rels/document.xml.rels': new TextEncoder().encode(
      relationshipsXml(document.hyperlinks, document.lists.length),
    ),
    'word/styles.xml': new TextEncoder().encode(stylesXml()),
    'docProps/core.xml': new TextEncoder().encode(coreXml(options.now ?? new Date())),
    'docProps/app.xml': new TextEncoder().encode(APP_XML),
  };
  if (document.lists.length > 0) {
    files['word/numbering.xml'] = new TextEncoder().encode(numberingXml(document.lists));
  }
  return zipSync(files, { level: 6 });
}

export { DOCX_MIME };

export function documentXmlText(blocks: readonly Block[]): string {
  return documentXml(blocks).xml;
}
