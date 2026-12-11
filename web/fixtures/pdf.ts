import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export type PdfFixtureOptions = {
  pages?: number;
  title?: string;
  author?: string;
  producer?: string;
};

/**
 * A small, non-trivial PDF: real text, rules and rectangles on every page,
 * with a full information dictionary. Used by the Playwright specs.
 */
export async function makePdf(options: PdfFixtureOptions = {}): Promise<Buffer> {
  const pages = options.pages ?? 3;
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);

  for (let index = 1; index <= pages; index += 1) {
    const page = document.addPage([595.28, 841.89]);
    page.drawText('SwiftUtils test document', {
      x: 64,
      y: 770,
      size: 22,
      font: bold,
      color: rgb(0.13, 0.12, 0.1),
    });
    page.drawText(`Page ${index} of ${pages}`, {
      x: 64,
      y: 730,
      size: 13,
      font,
      color: rgb(0.3, 0.28, 0.24),
    });
    page.drawRectangle({
      x: 64,
      y: 640,
      width: 467,
      height: 54,
      borderColor: rgb(0.75, 0.27, 0.12),
      borderWidth: 2,
      color: rgb(0.97, 0.96, 0.93),
    });
    for (let line = 0; line < 8; line += 1) {
      page.drawText(`Fixture line ${line + 1} on page ${index}. ` + 'The quick brown fox jumps over the lazy dog. '.repeat(line % 2 === 0 ? 1 : 2), {
        x: 64,
        y: 600 - line * 22,
        size: 11,
        font,
        color: rgb(0.13, 0.12, 0.1),
      });
    }
    page.drawLine({
      start: { x: 64, y: 400 },
      end: { x: 531, y: 400 },
      thickness: 1,
      color: rgb(0.8, 0.78, 0.74),
    });
  }

  document.setTitle(options.title ?? 'Quarterly report');
  document.setAuthor(options.author ?? 'Dana Vega');
  document.setSubject('Fixture document for the SwiftUtils test suite');
  document.setKeywords(['fixture', 'swiftutils', 'pdf']);
  document.setCreator('SwiftUtils fixture builder');
  document.setProducer(options.producer ?? 'Fixture Press 1.0');
  document.setCreationDate(new Date('2024-02-03T10:20:30Z'));
  document.setModificationDate(new Date('2024-02-04T11:22:33Z'));

  const bytes = await document.save({ useObjectStreams: false });
  return Buffer.from(bytes);
}
