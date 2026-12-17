import { PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { ConvertError, messageFor } from '../../convert/errors';
import { OUTPUT_BUDGET, outputBudget } from '../../convert/budget';
import type { Box } from '../../convert/placement';
import type { InputFile, Job, Options, OutputFile, Progress } from '../../convert/types';
import { buildPattern, matchBoxes, type FindPattern } from './find';
import { compress, imagesToPdf, merge, openPdf, organize, pageNumbers, parseRanges, protect, saveBytes, signPdf, split, watermark, fillForm, listFields, type FieldValue, type PageSpec } from './ops';
import { extractText, openPdfJs, pageTexts, reencodeJpeg, renderPage } from './render';
import { diffWords, type DiffOp } from '../../convert/diff';

const PDF = 'application/pdf';
const base = (n: string) => n.replace(/\.[^.]+$/, '') || 'document';
const buf = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
const pdfOut = async (name: string, bytes: Uint8Array | Promise<Uint8Array>): Promise<OutputFile> => ({ name, mime: PDF, bytes: buf(await bytes) });
const pw = (o: Options) => (o.password as string) || undefined;

async function toImages(f: InputFile, to: 'jpg' | 'png', o: Options, progress: Progress, spend: (bytes: number) => void): Promise<OutputFile[]> {
  const doc = await openPdfJs(f.bytes, pw(o));
  const wanted = o.pages ? parseRanges(String(o.pages), doc.numPages).flat() : [...Array(doc.numPages).keys()];
  const scale = Number(o.dpi ?? 150) / 72;
  const pad = String(doc.numPages).length;
  const out: OutputFile[] = [];
  for (const [i, idx] of wanted.entries()) {
    const type = to === 'jpg' ? 'image/jpeg' : 'image/png';
    const blob = await renderPage(doc, idx + 1, scale, type, Number(o.quality ?? 85) / 100);
    const suffix = wanted.length > 1 || doc.numPages > 1 ? `-page-${String(idx + 1).padStart(pad, '0')}` : '';
    spend(blob.size);
    out.push({ name: `${base(f.name)}${suffix}.${to}`, mime: type, bytes: await blob.arrayBuffer() });
    progress((i + 1) / wanted.length, `Page ${i + 1} of ${wanted.length}`);
  }
  await doc.loadingTask.destroy();
  return out;
}

async function convert(job: Extract<Job, { kind: 'convert' }>, progress: Progress): Promise<OutputFile[]> {
  const { from, to, files, options: o } = job;
  if (from === 'pdf' && (to === 'jpg' || to === 'png')) {
    // One file at a time, sharing one budget: page images are where outputs outgrow a phone.
    const spend = outputBudget(OUTPUT_BUDGET, 'page images', 'Pick a lower image quality, choose fewer pages, or use a computer.');
    const out: OutputFile[] = [];
    for (const f of files) out.push(...(await toImages(f, to, o, progress, spend)));
    return out;
  }
  if (from === 'pdf' && to === 'txt') {
    return Promise.all(files.map(async (f) => {
      const doc = await openPdfJs(f.bytes, pw(o));
      const text = await extractText(doc, progress);
      await doc.loadingTask.destroy();
      return { name: `${base(f.name)}.txt`, mime: 'text/plain', bytes: buf(new TextEncoder().encode(text)) };
    }));
  }
  if ((from === 'jpg' || from === 'png') && to === 'pdf') {
    const layout = { pageSize: (o.pageSize ?? 'a4') as 'a4', margin: Number(o.margin ?? 24) };
    const imgs = files.map((f) => ({ bytes: new Uint8Array(f.bytes), type: from as 'jpg' | 'png' }));
    if (o.combine !== false) return [await pdfOut(`${base(files[0].name)}${files.length > 1 ? ` + ${files.length - 1} more` : ''}.pdf`, saveBytes(await imagesToPdf(imgs, layout)))];
    return Promise.all(imgs.map(async (img, i) => pdfOut(`${base(files[i].name)}.pdf`, saveBytes(await imagesToPdf([img], layout)))));
  }
  throw new ConvertError('unsupported');
}

/** Page keys that can carry content outside the page's drawing: comments, links, metadata, thumbnails. */
const PAGE_EXTRAS = ['Annots', 'Metadata', 'PieceInfo', 'Thumb', 'AA'];

/**
 * Real redaction: each page with boxes is re-rendered to an image with the boxes painted black, and replaces
 * the page in a fresh document. Other pages are copied without their annotations. A fresh document has no
 * Info dictionary, outline, attachments, form or scripts, so none of those can carry the redacted text out.
 */
async function redact(bytes: ArrayBuffer, src: PDFDocument, o: Options, progress: Progress): Promise<Uint8Array> {
  const boxes = (o.boxes as Box[] | undefined) ?? [];
  if (!boxes.length) throw new ConvertError('unsupported', 'Mark something to redact first.');
  const js = await openPdfJs(bytes, pw(o));
  const out = await PDFDocument.create();
  const scale = Number(o.dpi ?? 200) / 72;
  for (let i = 0; i < js.numPages; i++) {
    const mine = boxes.filter((b) => b.page === i);
    if (mine.length) {
      const jpg = await renderPage(js, i + 1, scale, 'image/jpeg', 0.92, (ctx, w, h) => {
        ctx.fillStyle = '#000';
        for (const b of mine) ctx.fillRect(b.x * w, b.y * h, b.w * w, b.h * h);
      });
      const { width, height } = (await js.getPage(i + 1)).getViewport({ scale: 1 });
      out.addPage([width, height]).drawImage(await out.embedJpg(new Uint8Array(await jpg.arrayBuffer())), { x: 0, y: 0, width, height });
    } else {
      const [page] = await out.copyPages(src, [i]);
      for (const key of PAGE_EXTRAS) page.node.delete(PDFName.of(key));
      out.addPage(page);
    }
    progress((i + 1) / js.numPages, `Page ${i + 1} of ${js.numPages}`);
  }
  await js.loadingTask.destroy();
  return saveBytes(out);
}

async function action(job: Extract<Job, { kind: 'action' }>, progress: Progress): Promise<OutputFile[]> {
  const { files, options: o } = job;
  const name = base(files[0].name);

  if (job.action === 'thumbnails') {
    const doc = await openPdfJs(files[0].bytes, pw(o));
    const out: OutputFile[] = [];
    // `pages` (0-based) renders just those, so a page viewer can load what's on screen instead of the whole file.
    const wanted = Array.isArray(o.pages) ? (o.pages as number[]).filter((i) => i >= 0 && i < doc.numPages).map((i) => i + 1) : Array.from({ length: doc.numPages }, (_, i) => i + 1);
    for (const [k, n] of wanted.entries()) {
      const page = await doc.getPage(n);
      const scale = Number(o.maxPx ?? 180) / Math.max(page.view[2] - page.view[0], page.view[3] - page.view[1]);
      out.push({ name: `${n}.jpg`, mime: 'image/jpeg', bytes: await (await renderPage(doc, n, scale, 'image/jpeg', Number(o.quality ?? 0.7))).arrayBuffer() });
      progress((k + 1) / wanted.length);
    }
    await doc.loadingTask.destroy();
    return out;
  }

  if (job.action === 'page-sizes') {
    // Each page's size as shown (rotation applied), in points: cheap, nothing is rendered.
    const doc = await openPdfJs(files[0].bytes, pw(o));
    const sizes: { width: number; height: number }[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const { width, height } = (await doc.getPage(n)).getViewport({ scale: 1 });
      sizes.push({ width, height });
    }
    await doc.loadingTask.destroy();
    return [{ name: 'sizes.json', mime: 'application/json', bytes: buf(new TextEncoder().encode(JSON.stringify(sizes))) }];
  }

  if (job.action === 'merge') {
    const docs = [];
    for (const [i, f] of files.entries()) {
      docs.push(await openPdf(f.bytes, pw(o)));
      progress((i + 1) / (files.length + 1));
    }
    return [await pdfOut(`${name} (merged).pdf`, saveBytes(await merge(docs)))];
  }

  if (job.action === 'compare-text') {
    // A password error says which file wants it, so the page can ask in the right slot.
    const open = async (file: InputFile, password: unknown, side: string) => {
      try {
        return await openPdfJs(file.bytes, (password as string) || undefined);
      } catch (e) {
        if (e instanceof ConvertError && (e.code === 'password-required' || e.code === 'wrong-password')) throw new ConvertError(e.code, `${side}: ${messageFor(e.code)}`);
        throw e;
      }
    };
    const [docA, docB] = [await open(files[0], o.passwordA, 'Original'), await open(files[1], o.passwordB, 'Changed')];
    const [a, b] = [await pageTexts(docA, (v) => progress(v / 2)), await pageTexts(docB, (v) => progress(0.5 + v / 2))];
    await Promise.all([docA.loadingTask.destroy(), docB.loadingTask.destroy()]);
    // shortcut: pages are paired by number; an inserted page shifts every later pair. Upgrade by aligning on text similarity.
    const pages: { a: number | null; b: number | null; ops: DiffOp[] }[] = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => ({
      a: i < a.length ? i + 1 : null,
      b: i < b.length ? i + 1 : null,
      ops: diffWords(a[i] ?? '', b[i] ?? ''),
    }));
    return [{ name: 'compare.json', mime: 'application/json', bytes: buf(new TextEncoder().encode(JSON.stringify({ pages }))) }];
  }

  if (job.action === 'find-text') {
    const re = buildPattern(o.pattern as FindPattern, String(o.query ?? ''));
    if (!re) throw new ConvertError('unsupported', 'Type the words to find.');
    const js = await openPdfJs(files[0].bytes, pw(o));
    const boxes: Box[] = [];
    for (let n = 1; n <= js.numPages; n++) {
      const page = await js.getPage(n);
      const vp = page.getViewport({ scale: 1 });
      const items = (await page.getTextContent()).items.filter((it): it is Extract<typeof it, { str: string }> => 'str' in it);
      const toView = (r: number[]) => [...vp.convertToViewportPoint(r[0], r[1]), ...vp.convertToViewportPoint(r[2], r[3])];
      boxes.push(...matchBoxes(items, re, toView, vp.width, vp.height, n - 1));
      progress(n / js.numPages);
    }
    await js.loadingTask.destroy();
    return [{ name: 'boxes.json', mime: 'application/json', bytes: buf(new TextEncoder().encode(JSON.stringify(boxes))) }];
  }

  const doc = await openPdf(files[0].bytes, pw(o));
  switch (job.action) {
    case 'split': {
      const parts = await split(doc, o.mode === 'every-page' ? 'every-page' : 'ranges', String(o.ranges ?? ''));
      const ranges = o.mode === 'every-page' ? null : String(o.ranges).split(',').map((s) => s.trim().replace(/\s+/g, ''));
      return Promise.all(parts.map((p, i) => pdfOut(`${name} (${ranges ? `pages ${ranges[i]}` : `page ${i + 1}`}).pdf`, saveBytes(p))));
    }
    case 'organize': {
      const layout = (o.layout as PageSpec[] | undefined) ?? doc.getPageIndices().map((index) => ({ index, rotate: 0 }));
      return [await pdfOut(`${name}.pdf`, saveBytes(await organize(doc, layout)))];
    }
    case 'sign': {
      const placement = o.placement as { png: ArrayLike<number>; boxes: Box[] } | undefined;
      if (!placement) throw new ConvertError('unsupported', 'Place your signature on the page first.');
      await signPdf(doc, Uint8Array.from(placement.png), placement.boxes);
      return [await pdfOut(`${name} (signed).pdf`, saveBytes(doc))];
    }
    case 'form-fields':
      return [{ name: 'fields.json', mime: 'application/json', bytes: buf(new TextEncoder().encode(JSON.stringify(listFields(doc)))) }];
    case 'fill-form':
      fillForm(doc, (o.fields ?? {}) as Record<string, FieldValue>, !!o.flatten);
      return [await pdfOut(`${name} (filled).pdf`, saveBytes(doc))];
    case 'redact':
      return [await pdfOut(`${name} (redacted).pdf`, redact(files[0].bytes, doc, o, progress))];
    case 'compress':
    {
      await compress(doc, (o.level ?? 'balanced') as 'balanced', reencodeJpeg);
      const bytes = await saveBytes(doc);
      const input = job.files[0].bytes;
      // Never hand back a bigger file (a text-only PDF re-saves slightly larger).
      if (bytes.length >= input.byteLength) return [{ name: `${name} (compressed).pdf`, mime: PDF, bytes: input, note: 'Already small, kept as is' }];
      return [await pdfOut(`${name} (compressed).pdf`, bytes)];
    }
    case 'protect':
      return [await pdfOut(`${name} (protected).pdf`, protect(doc, String(o.newPassword ?? ''), { printing: o.printing !== false, copying: !!o.copying, editing: !!o.editing }))];
    case 'unlock':
      if (!pw(o)) throw new ConvertError('password-required');
      return [await pdfOut(`${name} (unlocked).pdf`, saveBytes(doc))];
    case 'watermark':
      await watermark(doc, String(o.text ?? ''), { opacity: Number(o.opacity ?? 25), position: (o.position ?? 'diagonal') as 'diagonal' });
      return [await pdfOut(`${name} (watermarked).pdf`, saveBytes(doc))];
    case 'page-numbers': {
      const startAt = Number.parseInt(String(o.startAt ?? '1'), 10);
      if (!Number.isFinite(startAt) || startAt < 0) throw new ConvertError('unsupported', 'Start at must be a whole number.');
      await pageNumbers(doc, { position: (o.position ?? 'bottom-center') as 'bottom-center', startAt, format: o.format === 'n-of-total' ? 'n-of-total' : 'n' });
      return [await pdfOut(`${name} (numbered).pdf`, saveBytes(doc))];
    }
  }
  throw new ConvertError('unsupported');
}

export async function run(job: Job, progress: Progress): Promise<OutputFile[]> {
  return job.kind === 'convert' ? convert(job, progress) : action(job, progress);
}
