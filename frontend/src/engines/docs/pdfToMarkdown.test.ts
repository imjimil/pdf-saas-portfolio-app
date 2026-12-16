// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { pdfToMarkdown } from './pdfToMarkdown';

/** One page; each line is [text, size, extra gap] drawn top-down with spacing proportional to size. */
async function pdf(lines: [string, number, number?][]): Promise<ArrayBuffer> {
  const d = await PDFDocument.create();
  const font = await d.embedFont(StandardFonts.Helvetica);
  const page = d.addPage([595, 842]);
  let y = 780;
  for (const [text, size, gapBefore = 0] of lines) {
    y -= gapBefore + size * 1.25;
    page.drawText(text, { x: 56, y, size, font });
  }
  return (await d.save()).buffer as ArrayBuffer;
}

describe('pdfToMarkdown', () => {
  it('large font becomes heading', async () => {
    const md = (await pdfToMarkdown(await pdf([['Annual report', 24], ['Results', 14, 10], ['Sales grew this year.', 11, 6]]))).markdown;
    expect(md).toMatch(/^# Annual report$/m);
    expect(md).toMatch(/^## Results$/m);
    expect(md).toMatch(/^Sales grew this year\.$/m);
  });

  it('bullets become list', async () => {
    const md = (await pdfToMarkdown(await pdf([['Shopping', 11], ['• Apples', 11, 8], ['• Pears', 11], ['1. First', 11, 8], ['2. Second', 11]]))).markdown;
    expect(md).toMatch(/^- Apples\n- Pears$/m);
    expect(md).toMatch(/^1\. First\n2\. Second$/m);
  });

  it('hyphenated words joined', async () => {
    const md = (await pdfToMarkdown(await pdf([['The conversion was extra-', 11], ['ordinarily fast and the', 11], ['result looked right.', 11]]))).markdown;
    expect(md).toContain('The conversion was extraordinarily fast and the result looked right.');
  });

  it('paragraph gaps split paragraphs and markdown characters are escaped', async () => {
    const md = (await pdfToMarkdown(await pdf([['First *para* line.', 11], ['Second para # here.', 11, 14]]))).markdown;
    expect(md).toContain('First \\*para\\* line.\n\nSecond para \\# here.');
  });
});
