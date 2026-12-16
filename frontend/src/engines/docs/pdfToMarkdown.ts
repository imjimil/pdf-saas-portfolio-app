import { OPS, type PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { openPdfJs } from '../pdf/render';

interface Line {
  text: string;
  x: number;
  y: number;
  size: number;
  page: number;
}
type Block = { kind: 'h1' | 'h2' | 'p' | 'ul' | 'ol' | 'img'; text: string; y: number; page: number; size: number };

const SAME_LINE = 2;
const PARA_GAP = 1.5;
const H1 = 1.35;
const H2 = 1.15;
const MIN_IMAGE_PT = 24;
const BULLET = /^[•▪◦●‣∙·*–-]\s+/;
const NUMBERED = /^(\d+)[.)]\s+/;

function weightedMedian(pairs: [number, number][]): number {
  const s = [...pairs].sort((a, b) => a[0] - b[0]);
  const total = s.reduce((n, [, w]) => n + w, 0);
  let acc = 0;
  for (const [v, w] of s) if ((acc += w) >= total / 2) return v;
  return s.at(-1)?.[0] ?? 0;
}

const escape = (t: string) =>
  t.replace(/([\\`*_[\]<>#])/g, '\\$1').replace(/^(\d+)\.(\s)/, '$1\\.$2').replace(/^([-+])(\s)/, '\\$1$2');

// shortcut: lines are read top-to-bottom across the whole page, so multi-column layouts interleave columns; upgrade with column detection (x-clustering) when users hit it.
function pageLines(items: TextItem[], page: number): Line[] {
  const glyphs = items
    .filter((it) => it.str.trim())
    .map((it) => ({ it, x: it.transform[4], y: it.transform[5], size: Math.hypot(it.transform[2], it.transform[3]) || it.height }))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: (typeof glyphs)[] = [];
  for (const g of glyphs) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0].y - g.y) <= SAME_LINE) row.push(g);
    else rows.push([g]);
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    let text = '';
    let end = -Infinity;
    for (const g of row) {
      if (text && g.x - end > g.size * 0.15 && !text.endsWith(' ') && !g.it.str.startsWith(' ')) text += ' ';
      text += g.it.str;
      end = g.x + g.it.width;
    }
    const size = weightedMedian(row.map((g) => [g.size, g.it.str.length]));
    return { text: text.replace(/\s+/g, ' ').trim(), x: row[0].x, y: row[0].y, size, page };
  });
}

function join(a: string, b: string) {
  return /[A-Za-z]-$/.test(a) && /^[a-z]/.test(b) ? a.slice(0, -1) + b : `${a} ${b}`;
}

function toBlocks(lines: Line[], images: Block[]): Block[] {
  const body = weightedMedian(lines.map((l) => [l.size, l.text.length])) || 11;
  const gaps = lines.slice(1).flatMap((l, i) => (l.page === lines[i].page && lines[i].y > l.y ? [lines[i].y - l.y] : []));
  // Too few gaps to learn the document's line spacing from: assume ordinary 1.2× leading.
  const spacing = gaps.length >= 3 ? weightedMedian(gaps.map((g) => [g, 1])) : body * 1.2;
  const blocks: Block[] = [];
  let prev: Line | undefined;
  for (const l of lines) {
    const kind: Block['kind'] = l.size >= body * H1 ? 'h1' : l.size >= body * H2 ? 'h2' : BULLET.test(l.text) ? 'ul' : NUMBERED.test(l.text) ? 'ol' : 'p';
    const last = blocks.at(-1);
    const near = prev && prev.page === l.page && prev.y - l.y <= spacing * PARA_GAP;
    const continues =
      last && near &&
      ((kind === 'p' && (last.kind === 'p' || last.kind === 'ul' || last.kind === 'ol') && Math.abs(last.size - l.size) < 1) ||
        ((kind === 'h1' || kind === 'h2') && last.kind === kind));
    if (continues) last.text = join(last.text, l.text);
    else blocks.push({ kind, text: l.text, y: l.y, page: l.page, size: l.size });
    prev = l;
  }
  return [...blocks, ...images].sort((a, b) => a.page - b.page || b.y - a.y);
}

function render(blocks: Block[]): string {
  let out = '';
  blocks.forEach((b, i) => {
    const prev = blocks[i - 1];
    const list = b.kind === 'ul' || b.kind === 'ol';
    if (i) out += list && prev.kind === b.kind ? '\n' : '\n\n';
    if (b.kind === 'h1') out += `# ${escape(b.text)}`;
    else if (b.kind === 'h2') out += `## ${escape(b.text)}`;
    else if (b.kind === 'ul') out += `- ${escape(b.text.replace(BULLET, ''))}`;
    else if (b.kind === 'ol') out += `${b.text.match(NUMBERED)![1]}. ${escape(b.text.replace(NUMBERED, ''))}`;
    else if (b.kind === 'img') out += `![](${b.text})`;
    else out += escape(b.text);
  });
  return out + '\n';
}

type Mat = [number, number, number, number, number, number];
const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

interface PdfImage { width: number; height: number; bitmap?: ImageBitmap; data?: Uint8ClampedArray; kind?: number }

async function encode(img: PdfImage): Promise<Blob | null> {
  if (typeof OffscreenCanvas === 'undefined') return null;
  const c = new OffscreenCanvas(img.width, img.height);
  const ctx = c.getContext('2d')!;
  if (img.bitmap) ctx.drawImage(img.bitmap, 0, 0);
  else if (img.data) {
    const px = img.width * img.height;
    const rgba = new Uint8ClampedArray(px * 4);
    const bpp = img.data.length / px;
    if (bpp !== 3 && bpp !== 4) return null; // 1-bit masks and odd layouts: skip
    for (let i = 0; i < px; i++) {
      rgba.set(img.data.subarray(i * bpp, i * bpp + 3), i * 4);
      rgba[i * 4 + 3] = bpp === 4 ? img.data[i * 4 + 3] : 255;
    }
    ctx.putImageData(new ImageData(rgba, img.width, img.height), 0, 0);
  } else return null;
  // Photos stay JPEG-sized; only images that really use transparency need PNG.
  const a = ctx.getImageData(0, 0, img.width, img.height).data;
  let opaque = true;
  for (let i = 3; i < a.length && opaque; i += 4) opaque = a[i] === 255;
  return opaque ? c.convertToBlob({ type: 'image/jpeg', quality: 0.9 }) : c.convertToBlob({ type: 'image/png' });
}

const objOf = (page: PDFPageProxy, name: string) =>
  new Promise<PdfImage | null>((resolve) => {
    const store = name.startsWith('g_') ? page.commonObjs : page.objs;
    const timer = setTimeout(() => resolve(null), 5000);
    store.get(name, (o: PdfImage) => (clearTimeout(timer), resolve(o)));
  });

async function pageImages(page: PDFPageProxy, n: number, dir: string, files: Record<string, Blob>): Promise<Block[]> {
  const ops = await page.getOperatorList();
  const stack: Mat[] = [];
  let ctm: Mat = [1, 0, 0, 1, 0, 0];
  const out: Block[] = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    const args = ops.argsArray[i];
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore) ctm = stack.pop() ?? ctm;
    else if (fn === OPS.transform) ctm = mul(ctm, args as Mat);
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
      const w = Math.hypot(ctm[0], ctm[1]);
      const h = Math.hypot(ctm[2], ctm[3]);
      if (w < MIN_IMAGE_PT || h < MIN_IMAGE_PT) continue; // icons and rules
      const img = fn === OPS.paintImageXObject ? await objOf(page, args[0]) : (args[0] as PdfImage);
      const blob = img && (await encode(img));
      if (!blob) continue;
      // Flat names: pandoc-wasm's virtual file system doesn't resolve nested input paths.
      const name = `${dir}-page-${n}-${out.length + 1}.${blob.type === 'image/png' ? 'png' : 'jpg'}`;
      files[name] = blob;
      out.push({ kind: 'img', text: name, y: ctm[5] + Math.max(0, ctm[3]), page: n, size: 0 });
    }
  }
  return out;
}

/** Rebuilds a PDF's reading flow as Markdown: headings, paragraphs, lists and images. Layout is not kept. */
export async function pdfToMarkdown(bytes: ArrayBuffer, password?: string, imagePrefix = 'image'): Promise<{ markdown: string; images: Record<string, Blob> }> {
  const doc = await openPdfJs(bytes, password);
  const lines: Line[] = [];
  const imgs: Block[] = [];
  const images: Record<string, Blob> = {};
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    lines.push(...pageLines((await page.getTextContent()).items.filter((i): i is TextItem => 'str' in i), n));
    imgs.push(...(await pageImages(page, n, imagePrefix, images)));
    page.cleanup();
  }
  await doc.loadingTask.destroy();
  return { markdown: render(toBlocks(lines, imgs)), images };
}
