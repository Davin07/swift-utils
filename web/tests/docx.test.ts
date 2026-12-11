import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { makeDocx } from '../fixtures/docx';
import { blocksToHtml, blocksToMarkdown, blocksToText } from '../src/lib/docx/render';
import { parseInline, markdownToBlocks } from '../src/lib/docx/markdown';
import { readDocx } from '../src/lib/docx/read';
import { documentXmlText, docxBytes, DOCX_MIME } from '../src/lib/docx/write';
import type { Block } from '../src/lib/docx/blocks';

const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

describe('reading a real docx package', () => {
  const document = readDocx(new Uint8Array(makeDocx())).document;

  it('maps the title to a level-one heading and keeps bold runs apart', () => {
    const heading = document.blocks[0];
    expect(heading).toMatchObject({ kind: 'heading', level: 1 });
    expect(heading && 'runs' in heading ? heading.runs.map((run) => run.text).join('') : '').toBe('Quarterly report');

    const paragraph = document.blocks[1];
    expect(paragraph).toMatchObject({ kind: 'paragraph' });
    const runs = paragraph && 'runs' in paragraph ? paragraph.runs : [];
    expect(runs).toEqual([
      expect.objectContaining({ text: 'Revenue rose in ' }),
      expect.objectContaining({ text: 'every region', bold: true }),
      expect.objectContaining({ text: ' this quarter.' }),
    ]);
  });

  it('resolves the hyperlink target and italic run', () => {
    const paragraph = document.blocks[2];
    const runs = paragraph && 'runs' in paragraph ? paragraph.runs : [];
    expect(runs).toEqual([
      expect.objectContaining({ text: 'Read the ' }),
      expect.objectContaining({ text: 'detailed notes', italic: true }),
      expect.objectContaining({ text: ' or visit ' }),
      expect.objectContaining({ text: 'the site', link: 'https://example.com/report' }),
      expect.objectContaining({ text: '.' }),
    ]);
  });

  it('groups consecutive numbering into one ordered list and keeps the table', () => {
    expect(document.blocks[4]).toMatchObject({
      kind: 'list',
      ordered: true,
    });
    expect(document.blocks[5]).toMatchObject({
      kind: 'table',
      rows: [
        ['Region', 'Growth'],
        ['North', '12%'],
      ],
    });
  });

  it('reads core properties as title and author', () => {
    expect(document.title).toBe('Quarterly report');
    expect(document.author).toBe('Dana Vega');
  });
});

describe('writing a docx package', () => {
  const blocks: Block[] = [
    { kind: 'heading', level: 2, runs: [{ text: 'Release notes' }] },
    { kind: 'paragraph', runs: [{ text: 'Plain ' }, { text: 'bold', bold: true }, { text: ' and ' }, { text: 'italic', italic: true }] },
    { kind: 'list', ordered: true, items: [[{ text: 'First' }], [{ text: 'Second' }]] },
    { kind: 'list', ordered: false, items: [[{ text: 'Bullet' }]] },
    { kind: 'paragraph', runs: [{ text: 'Docs', link: 'https://example.com' }] },
    { kind: 'table', rows: [['Item', 'Count'], ['Pages', '3']] },
    { kind: 'code', text: 'npm run build\nnpm test' },
  ];
  const bytes = docxBytes(blocks, { now: new Date('2026-01-02T03:04:05Z') });
  const files = unzipSync(bytes);
  const xml = decode(files['word/document.xml']!);

  it('is a zip package with the expected parts', () => {
    expect(Object.keys(files).sort()).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'docProps/app.xml',
      'docProps/core.xml',
      'word/_rels/document.xml.rels',
      'word/document.xml',
      'word/numbering.xml',
      'word/styles.xml',
    ]);
    expect(DOCX_MIME).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  });

  it('writes the runs, heading style, list and hyperlink into document.xml', () => {
    expect(xml).toContain('<w:pStyle w:val="Heading2"/>');
    expect(xml).toContain('<w:b/>');
    expect(xml).toContain('<w:t xml:space="preserve">bold</w:t>');
    expect(xml).toContain('<w:i/>');
    expect(xml).toContain('<w:numId w:val="1"/>');
    expect(xml).toContain('<w:numId w:val="2"/>');
    expect(decode(files['word/numbering.xml']!)).toContain(
      '<w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>',
    );
    expect(xml).toContain('<w:hyperlink r:id="rIdLink1">');
    expect(decode(files['word/_rels/document.xml.rels']!)).toContain('Target="https://example.com"');
    expect(xml).toContain('<w:tbl>');
    expect(xml).toContain('<w:br/>');
    expect(xml).not.toContain('&lt;w:br/&gt;');
  });

  it('round-trips through the reader', () => {
    const parsed = readDocx(bytes).document;
    expect(parsed.blocks[0]).toMatchObject({ kind: 'heading', level: 2 });
    expect(parsed.blocks[1]).toMatchObject({
      kind: 'paragraph',
      runs: expect.arrayContaining([expect.objectContaining({ text: 'bold', bold: true })]),
    });
    expect(parsed.blocks[2]).toMatchObject({ kind: 'list', ordered: true });
  });

  it('produces well-formed XML with no unescaped ampersand', () => {
    expect(xml).not.toMatch(/&(?!amp;|lt;|gt;|quot;)/);
    expect(documentXmlText([{ kind: 'paragraph', runs: [{ text: 'a & b < c' }] }])).toContain('a &amp; b &lt; c');
  });
});

describe('rendering blocks', () => {
  const blocks: Block[] = [
    { kind: 'heading', level: 1, runs: [{ text: 'A < B' }] },
    { kind: 'paragraph', runs: [{ text: 'safe', bold: true }, { text: ' link', link: 'javascript:alert(1)' }] },
    { kind: 'paragraph', runs: [{ text: 'ok', link: 'https://example.com' }] },
    { kind: 'list', ordered: false, items: [[{ text: 'one' }]] },
    { kind: 'code', text: 'if (a < b) {}' },
  ];

  it('escapes HTML and refuses javascript: links', () => {
    const html = blocksToHtml(blocks);
    expect(html).toContain('<h1>A &lt; B</h1>');
    expect(html).toContain('<strong>safe</strong>');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('<a href="https://example.com">ok</a>');
    expect(html).toContain('if (a &lt; b) {}');
  });

  it('writes Markdown and plain text', () => {
    const markdown = blocksToMarkdown(blocks);
    expect(markdown).toContain('# A < B');
    expect(markdown).toContain('**safe**');
    expect(markdown).toContain('[ok](https://example.com)');
    expect(markdown).toContain('- one');
    const text = blocksToText(blocks);
    expect(text).toContain('- one');
    expect(text).toContain('if (a < b) {}');
  });
});

describe('Markdown input', () => {
  it('reads headings, paragraphs, lists, links and tables', () => {
    const blocks = markdownToBlocks(`# Title

Some **bold** and *italic* with [a link](https://example.com).

1. First
2. Second

| A | B |
| --- | --- |
| 1 | 2 |
`);
    expect(blocks[0]).toMatchObject({ kind: 'heading', level: 1 });
    expect(blocks[1]).toMatchObject({
      kind: 'paragraph',
      runs: expect.arrayContaining([expect.objectContaining({ text: 'bold', bold: true })]),
    });
    expect(blocks[2]).toMatchObject({ kind: 'list', ordered: true });
    expect(blocks[3]).toMatchObject({ kind: 'table', rows: [['A', 'B'], ['1', '2']] });
  });

  it('parses inline code, escapes and nested emphasis', () => {
    expect(parseInline('a \\*literal\\* `code` **bold** _italic_')).toEqual([
      { text: 'a *literal* ' },
      { text: 'code', code: true },
      { text: ' ' },
      { text: 'bold', bold: true },
      { text: ' ' },
      { text: 'italic', italic: true },
    ]);
  });
});
