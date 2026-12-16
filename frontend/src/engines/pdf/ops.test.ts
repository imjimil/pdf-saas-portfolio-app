// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { PDFDocument } from '@cantoo/pdf-lib';
import { openPdf, merge, split, organize, protect, watermark, pageNumbers, compress, imagesToPdf, saveBytes } from './ops';

const jpg = new Uint8Array(readFileSync(new URL('../../../tests/fixtures/photo.jpg', import.meta.url)));
const tinyJpg = new Uint8Array(readFileSync(new URL('../../../tests/fixtures/sample.jpg', import.meta.url)));

async function make(pages: number, label = 'p'): Promise<ArrayBuffer> {
  const d = await PDFDocument.create();
  for (let i = 0; i < pages; i++) d.addPage([200, 300]).drawText(`${label}${i + 1}`, { x: 20, y: 250, size: 12 });
  return (await d.save()).buffer as ArrayBuffer;
}
const pageCount = async (b: Uint8Array) => (await PDFDocument.load(b)).getPageCount();

describe('pdf ops', () => {
  it('merge keeps page count and order', async () => {
    const a = await openPdf(await make(2, 'a'));
    const b = await openPdf(await make(3, 'b'));
    const m = await merge([a, b]);
    expect(m.getPageCount()).toBe(5);
    expect(m.getPage(2).getSize()).toEqual({ width: 200, height: 300 });
  });

  it('split ranges 1-3,5 gives two docs with 3 and 1 pages', async () => {
    const parts = await split(await openPdf(await make(6)), 'ranges', '1-3, 5');
    expect(parts.map((p) => p.getPageCount())).toEqual([3, 1]);
    const each = await split(await openPdf(await make(3)), 'every-page');
    expect(each).toHaveLength(3);
  });

  it('invalid range "5-2" throws unsupported with message', async () => {
    const doc = await openPdf(await make(6));
    await expect(split(doc, 'ranges', '5-2')).rejects.toMatchObject({ code: 'unsupported', message: expect.stringMatching(/5-2/) });
    await expect(split(doc, 'ranges', '9')).rejects.toMatchObject({ message: expect.stringMatching(/has 6 pages/) });
    await expect(split(doc, 'ranges', 'abc')).rejects.toMatchObject({ code: 'unsupported' });
  });

  it('rotate and delete in organize', async () => {
    const doc = await openPdf(await make(4));
    const out = await organize(doc, [{ index: 3, rotate: 0 }, { index: 0, rotate: 90 }, { index: 1, rotate: 270 }]);
    expect(out.getPageCount()).toBe(3);
    expect(out.getPages().map((p) => p.getRotation().angle)).toEqual([0, 90, 270]);
  });

  it('protect then load without password throws password-required', async () => {
    const bytes = await protect(await openPdf(await make(2)), 'hunter22', { printing: true, copying: false, editing: false });
    await expect(openPdf(bytes.buffer as ArrayBuffer)).rejects.toMatchObject({ code: 'password-required' });
    const unlocked = await openPdf(bytes.buffer as ArrayBuffer, 'hunter22');
    const plain = await saveBytes(unlocked);
    expect(await pageCount(plain)).toBe(2); // loads with no password at all
  });

  it('protect rejects short passwords', async () => {
    await expect(protect(await openPdf(await make(1)), 'abc', {})).rejects.toMatchObject({ message: expect.stringMatching(/at least 4/) });
  });

  it('unlock with wrong password throws wrong-password', async () => {
    const bytes = await protect(await openPdf(await make(1)), 'hunter22', {});
    await expect(openPdf(bytes.buffer as ArrayBuffer, 'nope')).rejects.toMatchObject({ code: 'wrong-password' });
  });

  it('compress balanced output ≤ input size on image-heavy fixture', async () => {
    const doc = await imagesToPdf([{ bytes: jpg, type: 'jpg' }, { bytes: jpg, type: 'jpg' }], { pageSize: 'fit', margin: 0 });
    const before = await saveBytes(doc);
    let calls = 0;
    const reencode = async (_b: Uint8Array, maxPx: number, q: number) => {
      calls++;
      expect([maxPx, q]).toEqual([2000, 0.75]);
      return { bytes: tinyJpg, width: 64, height: 48 };
    };
    const small = await openPdf(before.buffer as ArrayBuffer);
    await compress(small, 'balanced', reencode);
    const after = await saveBytes(small);
    expect(calls).toBeGreaterThan(0);
    expect(after.length).toBeLessThan(before.length);
    expect(await pageCount(after)).toBe(2);
  });

  it('watermark adds text to every page', async () => {
    const doc = await openPdf(await make(3));
    const before = (await saveBytes(doc)).length;
    await watermark(doc, 'CONFIDENTIAL', { opacity: 25, position: 'diagonal' });
    await pageNumbers(doc, { position: 'bottom-center', startAt: 1, format: 'n-of-total' });
    const out = await saveBytes(doc);
    expect(out.length).toBeGreaterThan(before);
    await expect(watermark(doc, '   ', { opacity: 25, position: 'center' })).rejects.toMatchObject({ code: 'unsupported' });
  });

  it('images to pdf: fit uses image size, a4 uses A4', async () => {
    const fit = await imagesToPdf([{ bytes: jpg, type: 'jpg' }], { pageSize: 'fit', margin: 0 });
    expect(fit.getPage(0).getSize()).toEqual({ width: 1600, height: 1200 });
    const a4 = await imagesToPdf([{ bytes: jpg, type: 'jpg' }], { pageSize: 'a4', margin: 36 });
    expect(a4.getPage(0).getSize().width).toBeCloseTo(841.89, 0); // landscape photo → landscape A4
  });
});
