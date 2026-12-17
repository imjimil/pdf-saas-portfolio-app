// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { PDFDict, PDFDocument, PDFName, PDFString, degrees } from '@cantoo/pdf-lib';
import { openPdf, merge, split, organize, protect, watermark, pageNumbers, compress, imagesToPdf, saveBytes, signPdf, listFields, fillForm } from './ops';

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

/** photo.jpg with an EXIF orientation tag, as phones write portrait photos (6 = rotate 90° clockwise). */
function withOrientation(src: Uint8Array, o: number): Uint8Array {
  const tiff = [0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, o, 0, 0, 0, 0, 0, 0, 0];
  const body = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const len = body.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, len >> 8, len & 0xff, ...body, ...src.subarray(2)]);
}

describe('real-world PDFs and photos', () => {
  it('a PDF with only an owner password (opens without one) can be edited', async () => {
    const d = await PDFDocument.load(await make(3));
    d.encrypt({ userPassword: '', ownerPassword: 'owner-secret', permissions: { copying: false } });
    const locked = (await d.save()).buffer as ArrayBuffer;
    const doc = await openPdf(locked);
    expect(doc.getPageCount()).toBe(3);
    expect(await pageCount(await saveBytes(doc))).toBe(3);
  });

  it('Add password sets a separate owner password, so the permission toggles hold', async () => {
    const doc = await openPdf(await make(1));
    let seen: { userPassword?: string; ownerPassword?: string } = {};
    const real = doc.encrypt.bind(doc);
    doc.encrypt = (o) => ((seen = o), real(o));
    await protect(doc, 'open-sesame', { copying: false, editing: false });
    expect(seen.userPassword).toBe('open-sesame');
    expect(seen.ownerPassword).not.toBe('open-sesame');
    expect(seen.ownerPassword!.length).toBeGreaterThanOrEqual(32);
  });

  it('portrait phone photos (EXIF orientation 6) become portrait pages', async () => {
    const plain = await imagesToPdf([{ bytes: jpg, type: 'jpg' }], { pageSize: 'fit', margin: 0 });
    const { width, height } = plain.getPage(0).getSize();
    expect(width).toBeGreaterThan(height); // the fixture is landscape as stored
    for (const o of [6, 8]) {
      const fit = await imagesToPdf([{ bytes: withOrientation(jpg, o), type: 'jpg' }], { pageSize: 'fit', margin: 0 });
      expect(fit.getPage(0).getSize(), `orientation ${o}`).toEqual({ width: height, height: width });
      const a4 = await imagesToPdf([{ bytes: withOrientation(jpg, o), type: 'jpg' }], { pageSize: 'a4', margin: 24 });
      expect(a4.getPage(0).getSize().height).toBeGreaterThan(a4.getPage(0).getSize().width);
    }
  });
});

const ONE_PX_PNG = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));

describe('signPdf', () => {
  it('draws the signature on the chosen pages, rotated pages included', async () => {
    const doc = await openPdf(await make(2));
    doc.getPage(1).setRotation(degrees(90));
    await signPdf(doc, ONE_PX_PNG, [{ page: 0, x: 0.1, y: 0.1, w: 0.3, h: 0.1 }, { page: 1, x: 0.5, y: 0.5, w: 0.2, h: 0.2 }]);
    const xobjects = (i: number) => doc.getPage(i).node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict)?.keys().length ?? 0;
    expect([xobjects(0), xobjects(1)]).toEqual([1, 1]); // one image on each signed page
    await expect(signPdf(doc, ONE_PX_PNG, [])).rejects.toMatchObject({ code: 'unsupported' });
  });
  it('fits the signature inside a box of another shape instead of stretching it', async () => {
    const doc = await openPdf(await make(1)); // 200 × 300
    // A square 1 px picture in a box 100 pt wide and 30 pt tall: drawn 30 × 30, centred.
    const page = doc.getPage(0);
    const calls: { x?: number; y?: number; width?: number; height?: number }[] = [];
    const draw = page.drawImage.bind(page);
    page.drawImage = (img, o) => (calls.push(o ?? {}), draw(img, o));
    await signPdf(doc, ONE_PX_PNG, [{ page: 0, x: 0.25, y: 0.5, w: 0.5, h: 0.1 }]);
    expect(calls).toHaveLength(1);
    const [c] = calls;
    expect([c.width, c.height]).toEqual([30, 30]);
    expect(c.x).toBeCloseTo(85, 6); // 50 + (100 − 30) / 2
    expect(c.y).toBeCloseTo(120, 6); // 300 − (0.5 + 0.1) × 300
  });
});

async function formPdf() {
  const d = await PDFDocument.create();
  const page = d.addPage([400, 400]);
  const form = d.getForm();
  const name = form.createTextField('applicant.name[0]');
  name.addToPage(page, { x: 20, y: 340, width: 200, height: 20 });
  name.acroField.dict.set(PDFName.of('TU'), PDFString.of('Full name'));
  form.createCheckBox('agree').addToPage(page, { x: 20, y: 300, width: 14, height: 14 });
  const size = form.createDropdown('size');
  size.addOptions(['S', 'M', 'L']);
  size.addToPage(page, { x: 20, y: 260, width: 80, height: 20 });
  const fixed = form.createTextField('ref_no');
  fixed.setText('A-1');
  fixed.enableReadOnly();
  fixed.addToPage(page, { x: 20, y: 220, width: 80, height: 20 });
  return openPdf((await d.save()).buffer as ArrayBuffer);
}

describe('forms', () => {
  it('lists fields with labels, types and values', async () => {
    const f = listFields(await formPdf());
    expect(f.map((x) => [x.name, x.label, x.type, x.readOnly])).toEqual([
      ['applicant.name[0]', 'Full name', 'text', false],
      ['agree', 'agree', 'checkbox', false],
      ['size', 'size', 'dropdown', false],
      ['ref_no', 'ref no', 'text', true],
    ]);
    expect(f[2].options).toEqual(['S', 'M', 'L']);
  });

  it('labels a field with no tooltip from its tidied name', async () => {
    const d = await PDFDocument.create();
    d.getForm().createTextField('topmostSubform[0].Page1[0].f1_01[0]').addToPage(d.addPage([200, 200]), { x: 10, y: 10, width: 80, height: 20 });
    expect(listFields(await openPdf((await d.save()).buffer as ArrayBuffer))[0].label).toBe('f1 01');
  });

  it('fills, skips read-only and unknown fields, and keeps fields editable by default', async () => {
    const doc = await formPdf();
    fillForm(doc, { 'applicant.name[0]': 'Ada Lovelace', agree: true, size: 'M', ref_no: 'HACKED', nope: 'x' }, false);
    const back = await PDFDocument.load(await saveBytes(doc));
    const form = back.getForm();
    expect(form.getTextField('applicant.name[0]').getText()).toBe('Ada Lovelace');
    expect(form.getCheckBox('agree').isChecked()).toBe(true);
    expect(form.getDropdown('size').getSelected()).toEqual(['M']);
    expect(form.getTextField('ref_no').getText()).toBe('A-1');
  });

  it('flatten removes the fields', async () => {
    const doc = await formPdf();
    fillForm(doc, { 'applicant.name[0]': 'Ada' }, true);
    expect((await PDFDocument.load(await saveBytes(doc))).getForm().getFields()).toHaveLength(0);
  });

  it('explains answers it cannot draw and choices that do not exist', async () => {
    await expect(async () => fillForm(await formPdf(), { 'applicant.name[0]': '你好' }, false)).rejects.toMatchObject({ code: 'unsupported', message: expect.stringMatching(/characters/) });
    await expect(async () => fillForm(await formPdf(), { size: 'XXL' }, false)).rejects.toMatchObject({ message: '"size" doesn\'t have the choice "XXL".' });
  });

  it('refuses a pure-XFA form', async () => {
    const doc = await openPdf(await make(1));
    doc.catalog.getOrCreateAcroForm().dict.set(PDFName.of('XFA'), PDFString.of('<xdp/>')); // an AcroForm with XFA and no fields
    expect(() => listFields(doc)).toThrow(/XFA/);
  });
});
