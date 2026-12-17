import {
  PDFCheckBox, PDFDocument, PDFDropdown, PDFHexString, PDFName, PDFNumber, PDFOptionList, PDFRadioGroup, PDFRawStream, PDFString, PDFTextField,
  StandardFonts, degrees, rgb, type PDFPage,
} from '@cantoo/pdf-lib';
import { ConvertError } from '../../convert/errors';
import { containBox, imagePlacement, normRotation, toUserSpace, type Box } from '../../convert/placement';

const MIN_PASSWORD = 4;

/** Loads a PDF; encrypted files need the password and come back as an unencrypted copy. */
export async function openPdf(bytes: ArrayBuffer, password?: string): Promise<PDFDocument> {
  const head = new TextDecoder('latin1').decode(new Uint8Array(bytes, 0, Math.min(1024, bytes.byteLength)));
  if (!head.includes('%PDF-')) throw new ConvertError('corrupt', "This file isn't a PDF.");
  let doc: PDFDocument;
  let encrypted = !!password;
  const load = (pw?: string) => PDFDocument.load(bytes, { password: pw, updateMetadata: false });
  try {
    try {
      doc = await load(password || undefined);
    } catch (e) {
      if (password || !/is encrypted/i.test((e as Error).message ?? '')) throw e;
      // Files with only an owner password (bank statements, tickets) open with an empty one.
      doc = await load('');
      encrypted = true;
    }
  } catch (e) {
    const name = (e as Error).constructor?.name;
    const msg = (e as Error).message ?? '';
    if (name === 'EncryptedPDFError' || /is encrypted/i.test(msg)) throw new ConvertError(password ? 'wrong-password' : 'password-required');
    if (/password/i.test(msg)) throw new ConvertError(password ? 'wrong-password' : 'password-required');
    throw new ConvertError('corrupt', "This PDF looks damaged and couldn't be opened. Try exporting it again.");
  }
  if (!encrypted) return doc;
  // pdf-lib keeps the /Encrypt entry on re-save even after decrypting; copying pages into a fresh document drops it.
  const fresh = await PDFDocument.create();
  for (const p of await fresh.copyPages(doc, doc.getPageIndices())) fresh.addPage(p);
  return fresh;
}

export const saveBytes = (doc: PDFDocument) => doc.save({ useObjectStreams: true });

export async function merge(docs: PDFDocument[]): Promise<PDFDocument> {
  const out = await PDFDocument.create();
  for (const d of docs) for (const p of await out.copyPages(d, d.getPageIndices())) out.addPage(p);
  return out;
}

/** "1-3, 5" → [[0,1,2],[4]]. Errors name the bad part, like the old server did. */
export function parseRanges(input: string, pageCount: number): number[][] {
  const parts = input.split(',').map((s) => s.trim()).filter(Boolean);
  if (!parts.length) throw new ConvertError('unsupported', 'Enter the pages you want, for example 1-3, 5.');
  return parts.map((part) => {
    const m = part.match(/^(\d+)\s*(?:-\s*(\d+))?$/);
    if (!m) throw new ConvertError('unsupported', `"${part}" isn't a page selection. Use a format like 1-3, 5, 8-10.`);
    const start = Number(m[1]);
    const end = m[2] ? Number(m[2]) : start;
    if (start < 1 || end < start) throw new ConvertError('unsupported', `Page range ${part} isn't valid.`);
    if (end > pageCount)
      throw new ConvertError('unsupported', `This PDF has ${pageCount} page${pageCount === 1 ? '' : 's'}, so page ${end} doesn't exist.`);
    return Array.from({ length: end - start + 1 }, (_, i) => start - 1 + i);
  });
}

async function pick(src: PDFDocument, indices: number[]): Promise<PDFDocument> {
  const out = await PDFDocument.create();
  for (const p of await out.copyPages(src, indices)) out.addPage(p);
  return out;
}

export async function split(doc: PDFDocument, mode: 'every-page' | 'ranges', ranges = ''): Promise<PDFDocument[]> {
  const groups = mode === 'ranges' ? parseRanges(ranges, doc.getPageCount()) : doc.getPageIndices().map((i) => [i]);
  return Promise.all(groups.map((g) => pick(doc, g)));
}

export interface PageSpec {
  index: number;
  rotate: number;
}

/** New page order; pages left out are deleted; `rotate` is added to each page's own rotation. */
export async function organize(doc: PDFDocument, layout: PageSpec[]): Promise<PDFDocument> {
  if (!layout.length) throw new ConvertError('unsupported', 'Keep at least one page.');
  const out = await pick(doc, layout.map((l) => l.index));
  out.getPages().forEach((p, i) => p.setRotation(degrees((p.getRotation().angle + layout[i].rotate) % 360)));
  return out;
}

export interface Permissions {
  printing?: boolean;
  copying?: boolean;
  editing?: boolean;
}

export async function protect(doc: PDFDocument, password: string, perms: Permissions): Promise<Uint8Array> {
  if (!password || password.length < MIN_PASSWORD) throw new ConvertError('unsupported', `The password must be at least ${MIN_PASSWORD} characters.`);
  doc.encrypt({
    userPassword: password,
    // A random owner password: if it were the open password, anyone opening the file would get full rights.
    ownerPassword: [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join(''),
    permissions: {
      printing: perms.printing === false ? false : 'highResolution',
      copying: !!perms.copying,
      modifying: !!perms.editing,
      annotating: !!perms.editing,
    },
  });
  return doc.save();
}

/** Standard fonts only cover Latin-1; strip what they can't draw rather than crash. */
const latin1 = (s: string) => s.replace(/[^\x20-\xFF]/g, '');

export async function watermark(doc: PDFDocument, text: string, o: { opacity: number; position: 'diagonal' | 'center' | 'footer' | 'tile' }) {
  const t = latin1(text.trim()).slice(0, 120);
  if (!t.trim()) throw new ConvertError('unsupported', 'Enter watermark text using Latin letters, numbers or punctuation.');
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const opacity = Math.min(1, Math.max(0.02, o.opacity / 100));
  const color = rgb(0.42, 0.16, 0.39);
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const size = o.position === 'footer' ? 10 : Math.max(18, Math.min(width, height) * 0.09);
    const w = font.widthOfTextAtSize(t, size);
    const draw = (x: number, y: number, rotate = 0) => page.drawText(t, { x, y, size, font, color, opacity, rotate: degrees(rotate) });
    if (o.position === 'footer') draw((width - w) / 2, 18);
    else if (o.position === 'center') draw((width - w) / 2, height / 2 - size / 3);
    else if (o.position === 'diagonal') {
      const r = Math.PI / 4;
      draw(width / 2 - (w / 2) * Math.cos(r) + (size / 3) * Math.sin(r), height / 2 - (w / 2) * Math.sin(r) - (size / 3) * Math.cos(r), 45);
    } else for (let y = -height; y < height * 2; y += size * 5) for (let x = -width; x < width * 2; x += w + size * 3) draw(x, y, 45);
  }
}

export async function pageNumbers(doc: PDFDocument, o: { position: 'bottom-center' | 'bottom-right' | 'top-right'; startAt: number; format: 'n' | 'n-of-total' }) {
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length + o.startAt - 1;
  pages.forEach((page: PDFPage, i) => {
    const n = i + o.startAt;
    const label = o.format === 'n-of-total' ? `${n} of ${total}` : String(n);
    const { width, height } = page.getSize();
    const size = 10;
    const w = font.widthOfTextAtSize(label, size);
    const x = o.position === 'bottom-center' ? (width - w) / 2 : width - w - 36;
    const y = o.position === 'top-right' ? height - 30 : 22;
    page.drawText(label, { x, y, size, font, color: rgb(0.23, 0.07, 0.22) });
  });
}

export type Reencoder = (jpeg: Uint8Array, maxPx: number, quality: number) => Promise<{ bytes: Uint8Array; width: number; height: number } | null>;

const LEVELS = { light: null, balanced: [2000, 0.75], strong: [1400, 0.55] } as const;
export type CompressLevel = keyof typeof LEVELS;

/** Re-encodes embedded JPEG images smaller; object streams do the rest on save. */
export async function compress(doc: PDFDocument, level: CompressLevel, reencode: Reencoder) {
  const cfg = LEVELS[level];
  if (!cfg) return;
  const [maxPx, quality] = cfg;
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const d = obj.dict;
    if (d.get(PDFName.of('Subtype')) !== PDFName.of('Image') || d.get(PDFName.of('ImageMask'))) continue;
    // shortcut: only DCTDecode (JPEG) images are re-encoded; Flate/JBIG2/JPX images stay as they are. Upgrade with a raw-pixel decoder when needed.
    if (d.get(PDFName.of('Filter')) !== PDFName.of('DCTDecode')) continue;
    const next = await reencode(obj.contents, maxPx, quality);
    if (!next || next.bytes.length >= obj.contents.length) continue;
    const nd = d.clone(doc.context);
    nd.set(PDFName.of('Width'), PDFNumber.of(next.width));
    nd.set(PDFName.of('Height'), PDFNumber.of(next.height));
    nd.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
    nd.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
    nd.set(PDFName.of('Length'), PDFNumber.of(next.bytes.length));
    nd.delete(PDFName.of('Decode'));
    nd.delete(PDFName.of('DecodeParms'));
    doc.context.assign(ref, PDFRawStream.of(nd, next.bytes));
  }
}

const SIZES = { a4: [595.28, 841.89], letter: [612, 792] } as const;

/**
 * Clockwise quarter turns a JPG's EXIF orientation asks for (phones store portrait photos sideways + a tag).
 * shortcut: mirrored orientations (2, 4, 5, 7) are turned but not flipped; they're rare outside scanners.
 */
export function quarterTurns(jpg: Uint8Array): number {
  const v = new DataView(jpg.buffer, jpg.byteOffset, jpg.byteLength);
  for (let i = 2; i + 4 < jpg.length && jpg[i] === 0xff; ) {
    const marker = jpg[i + 1];
    const len = v.getUint16(i + 2);
    if (marker === 0xda) break; // image data starts: no EXIF before it
    if (marker === 0xe1 && v.getUint32(i + 4) === 0x45786966) {
      const t = i + 10; // TIFF header
      const le = v.getUint16(t) === 0x4949;
      const ifd = t + v.getUint32(t + 4, le);
      for (let n = v.getUint16(ifd, le), k = 0; k < n; k++) {
        const entry = ifd + 2 + k * 12;
        if (v.getUint16(entry, le) !== 0x0112) continue;
        return ({ 3: 2, 4: 2, 5: 1, 6: 1, 7: 3, 8: 3 } as Record<number, number>)[v.getUint16(entry + 8, le)] ?? 0;
      }
      return 0;
    }
    i += 2 + len;
  }
  return 0;
}

export async function imagesToPdf(images: { bytes: Uint8Array; type: 'jpg' | 'png' }[], o: { pageSize: 'fit' | 'a4' | 'letter'; margin: number }): Promise<PDFDocument> {
  const doc = await PDFDocument.create();
  for (const img of images) {
    const e = img.type === 'jpg' ? await doc.embedJpg(img.bytes) : await doc.embedPng(img.bytes);
    const turn = img.type === 'jpg' ? quarterTurns(img.bytes) : 0;
    const [iw, ih] = turn % 2 ? [e.height, e.width] : [e.width, e.height]; // size as the photo is meant to be seen
    let page: PDFPage;
    let box: { x: number; y: number; w: number; h: number };
    if (o.pageSize === 'fit') {
      page = doc.addPage([iw + o.margin * 2, ih + o.margin * 2]);
      box = { x: o.margin, y: o.margin, w: iw, h: ih };
    } else {
      const [a, b] = SIZES[o.pageSize];
      const [pw, ph] = iw > ih ? [b, a] : [a, b]; // follow the photo's orientation
      const s = Math.min((pw - o.margin * 2) / iw, (ph - o.margin * 2) / ih);
      page = doc.addPage([pw, ph]);
      box = { x: (pw - iw * s) / 2, y: (ph - ih * s) / 2, w: iw * s, h: ih * s };
    }
    // pdf-lib rotates about the image's corner, counterclockwise; place that corner so the turned image fills the box.
    const { x, y, w, h } = box;
    if (turn === 1) page.drawImage(e, { x, y: y + h, width: h, height: w, rotate: degrees(-90) });
    else if (turn === 2) page.drawImage(e, { x: x + w, y: y + h, width: w, height: h, rotate: degrees(180) });
    else if (turn === 3) page.drawImage(e, { x: x + w, y, width: h, height: w, rotate: degrees(90) });
    else page.drawImage(e, { x, y, width: w, height: h });
  }
  return doc;
}

/** Draws a signature picture in each box. Boxes are fractions of the page as shown, so any /Rotate or CropBox lands right. */
export async function signPdf(doc: PDFDocument, png: Uint8Array, boxes: Box[]): Promise<void> {
  if (!boxes.length) throw new ConvertError('unsupported', 'Place your signature on the page first.');
  const image = await doc.embedPng(png);
  for (const b of boxes) {
    const page = doc.getPage(b.page);
    const cb = page.getCropBox();
    const rotate = normRotation(page.getRotation().angle);
    // The page as shown is turned a quarter for 90 and 270, so its width and height swap.
    const [shownW, shownH] = rotate % 180 ? [cb.height, cb.width] : [cb.width, cb.height];
    // Fit, never stretch: the preview shows the signature contained in its box, and so does the file.
    const fitted = containBox(b, image.width / image.height, shownW, shownH);
    const place = imagePlacement(toUserSpace(fitted, { view: [cb.x, cb.y, cb.x + cb.width, cb.y + cb.height], rotate }), rotate);
    page.drawImage(image, { ...place, rotate: degrees(place.rotate) });
  }
}

export type FieldValue = string | boolean | string[];

export interface FieldInfo {
  /** Full field name: the key in the answers. */
  name: string;
  /** The field's tooltip, else the tidied last segment of its name. */
  label: string;
  type: 'text' | 'checkbox' | 'dropdown' | 'radio' | 'list';
  /** Text: string. Checkbox: boolean. Dropdown and radio: the choice ('' if none). List: the chosen ones. */
  value: FieldValue;
  /** Dropdown, radio and list choices. */
  options?: string[];
  multiline?: boolean;
  /** A dropdown that accepts typed values. */
  editable?: boolean;
  readOnly: boolean;
}

const XFA_MESSAGE = "This form is built with XFA, which Burrow can't fill. Try Adobe Acrobat Reader.";

/** Form text for a field: its `/TU` tooltip, else `topmostSubform[0].Page1[0].f1_01[0]` tidied to `f1 01`. */
function fieldLabel(name: string, tooltip: unknown): string {
  if (tooltip instanceof PDFString || tooltip instanceof PDFHexString) {
    const text = tooltip.decodeText().trim();
    if (text) return text;
  }
  return name.split('.').pop()!.replace(/\[\d+\]/g, '').replace(/_/g, ' ').trim() || name;
}

/** The form's fillable fields, in order. Signature and push-button fields aren't listed. */
export function listFields(doc: PDFDocument): FieldInfo[] {
  // getForm() strips XFA data, so look for it first.
  const xfa = !!doc.catalog.getAcroForm()?.dict.has(PDFName.of('XFA'));
  const form = doc.getForm();
  const fields = form.getFields();
  if (xfa && !fields.length) throw new ConvertError('unsupported', XFA_MESSAGE);
  const out: FieldInfo[] = [];
  for (const f of fields) {
    const name = f.getName();
    const base = { name, label: fieldLabel(name, f.acroField.dict.lookup(PDFName.of('TU'))), readOnly: f.isReadOnly() };
    if (f instanceof PDFTextField) out.push({ ...base, type: 'text', value: f.getText() ?? '', multiline: f.isMultiline() });
    else if (f instanceof PDFCheckBox) out.push({ ...base, type: 'checkbox', value: f.isChecked() });
    else if (f instanceof PDFDropdown) out.push({ ...base, type: 'dropdown', value: f.getSelected()[0] ?? '', options: f.getOptions(), editable: f.isEditable() });
    else if (f instanceof PDFRadioGroup) out.push({ ...base, type: 'radio', value: f.getSelected() ?? '', options: f.getOptions() });
    else if (f instanceof PDFOptionList) out.push({ ...base, type: 'list', value: f.getSelected(), options: f.getOptions() });
  }
  return out;
}

const CANT_DRAW = "Some answers use characters this form's font can't show. Use Latin letters and try again.";

/** What the standard fonts that fill in forms can draw: Latin text in WinAnsi (Windows-1252). pdf-lib itself swaps other characters silently. */
const WIN_ANSI = /^[\t\n\r\x20-\x7e\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]*$/;
const drawable = (text: string) => WIN_ANSI.test(text);

/** Applies answers by field name. Read-only and unknown fields are left alone. `flatten` turns the answers into plain page content. */
export function fillForm(doc: PDFDocument, answers: Record<string, FieldValue>, flatten: boolean): void {
  // Drops any XFA, so a hybrid form shows the AcroForm fields that are filled here.
  const form = doc.getForm();
  for (const [name, v] of Object.entries(answers)) {
    const f = form.getFieldMaybe(name);
    if (!f || f.isReadOnly()) continue;
    if (f instanceof PDFTextField) {
      if (!drawable(String(v))) throw new ConvertError('unsupported', CANT_DRAW);
      f.setText(String(v));
    }
    else if (f instanceof PDFCheckBox) v ? f.check() : f.uncheck();
    else if (f instanceof PDFRadioGroup) v === '' ? f.clear() : f.select(String(v));
    else if (f instanceof PDFOptionList) f.select(v as string[]);
    else if (f instanceof PDFDropdown) {
      if (v === '') f.clear();
      else if (f.getOptions().includes(String(v)) || (f.isEditable() && drawable(String(v)))) f.select(String(v));
      else if (f.isEditable()) throw new ConvertError('unsupported', CANT_DRAW);
      else throw new ConvertError('unsupported', `"${fieldLabel(name, f.acroField.dict.lookup(PDFName.of('TU')))}" doesn't have the choice "${v}".`);
    }
  }
  try {
    form.updateFieldAppearances();
  } catch {
    throw new ConvertError('unsupported', CANT_DRAW);
  }
  if (flatten) form.flatten();
}
