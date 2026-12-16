import { PDFDocument, PDFName, PDFNumber, PDFRawStream, StandardFonts, degrees, rgb, type PDFPage } from '@cantoo/pdf-lib';
import { ConvertError } from '../../convert/errors';

const MIN_PASSWORD = 4;

/** Loads a PDF; encrypted files need the password and come back as an unencrypted copy. */
export async function openPdf(bytes: ArrayBuffer, password?: string): Promise<PDFDocument> {
  const head = new TextDecoder('latin1').decode(new Uint8Array(bytes, 0, Math.min(1024, bytes.byteLength)));
  if (!head.includes('%PDF-')) throw new ConvertError('corrupt', "This file isn't a PDF.");
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { password: password || undefined, updateMetadata: false });
  } catch (e) {
    const name = (e as Error).constructor?.name;
    const msg = (e as Error).message ?? '';
    if (name === 'EncryptedPDFError' || /is encrypted/i.test(msg)) throw new ConvertError(password ? 'wrong-password' : 'password-required');
    if (/password/i.test(msg)) throw new ConvertError(password ? 'wrong-password' : 'password-required');
    throw new ConvertError('corrupt', "This PDF looks damaged and couldn't be opened. Try exporting it again.");
  }
  if (!password) return doc;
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
    ownerPassword: password,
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

export async function imagesToPdf(images: { bytes: Uint8Array; type: 'jpg' | 'png' }[], o: { pageSize: 'fit' | 'a4' | 'letter'; margin: number }): Promise<PDFDocument> {
  const doc = await PDFDocument.create();
  for (const img of images) {
    const e = img.type === 'jpg' ? await doc.embedJpg(img.bytes) : await doc.embedPng(img.bytes);
    if (o.pageSize === 'fit') {
      doc.addPage([e.width + o.margin * 2, e.height + o.margin * 2]).drawImage(e, { x: o.margin, y: o.margin, width: e.width, height: e.height });
      continue;
    }
    const [a, b] = SIZES[o.pageSize];
    const [pw, ph] = e.width > e.height ? [b, a] : [a, b]; // follow the photo's orientation
    const s = Math.min((pw - o.margin * 2) / e.width, (ph - o.margin * 2) / e.height, 1e9);
    const w = e.width * s;
    const h = e.height * s;
    doc.addPage([pw, ph]).drawImage(e, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
  }
  return doc;
}
