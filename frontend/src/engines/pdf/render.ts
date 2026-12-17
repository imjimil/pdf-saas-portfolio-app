// The legacy build polyfills newer JS (e.g. Map.getOrInsertComputed) that older Safari and Chrome lack.
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { ConvertError } from '../../convert/errors';
import { fitScale } from '../../convert/canvas';

let setup: Promise<void> | undefined;
// Outside a browser (unit tests) there is no origin to fetch cmaps and fonts from; pdf.js then falls back.
const asset = (p: string) => (globalThis.location ? new URL(`/pdfjs/${p}/`, globalThis.location.origin).href : undefined);

/** pdf.js runs in this (already off-main-thread) worker via its fake-worker mode. */
export async function openPdfJs(bytes: ArrayBuffer, password?: string): Promise<PDFDocumentProxy> {
  setup ??= import('pdfjs-dist/legacy/build/pdf.worker.min.mjs').then((w) => void ((globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = w));
  await setup;
  try {
    return await getDocument({
      data: new Uint8Array(bytes.slice(0)),
      password: password || undefined,
      disableFontFace: true,
      // Explicit, because auto-detection reads document.baseURI, which doesn't exist in a worker.
      useWorkerFetch: true,
      disableWorkerRendering: true,
      useSystemFonts: false,
      cMapUrl: asset('cmaps'),
      cMapPacked: true,
      standardFontDataUrl: asset('standard_fonts'),
      wasmUrl: asset('wasm'),
      iccUrl: asset('iccs'),
    }).promise;
  } catch (e) {
    const err = e as { name?: string; code?: number };
    if (err.name === 'PasswordException') throw new ConvertError(err.code === 1 ? 'password-required' : 'wrong-password');
    throw new ConvertError('corrupt', "This PDF looks damaged and couldn't be opened. Try exporting it again.");
  }
}

/** `paint` draws on the finished page before it's encoded (redaction boxes). */
export async function renderPage(
  doc: PDFDocumentProxy,
  n: number,
  scale: number,
  type: 'image/jpeg' | 'image/png',
  quality: number,
  paint?: (ctx: OffscreenCanvasRenderingContext2D, w: number, h: number) => void,
): Promise<Blob> {
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: fitScale(base.width, base.height, scale) });
  const canvas = new OffscreenCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // PDFs assume white paper; JPEG has no alpha
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas: canvas as unknown as HTMLCanvasElement, canvasContext: ctx as unknown as CanvasRenderingContext2D, viewport: vp }).promise;
  page.cleanup();
  paint?.(ctx, canvas.width, canvas.height);
  return canvas.convertToBlob({ type, quality });
}

/** The text of each page, in reading order. */
export async function pageTexts(doc: PDFDocumentProxy, progress: (v: number) => void): Promise<string[]> {
  const pages: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const tc = await (await doc.getPage(n)).getTextContent();
    pages.push(tc.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : '') : '')).join('').replace(/[ \t]+\n/g, '\n').trim());
    progress(n / doc.numPages);
  }
  return pages;
}

export async function extractText(doc: PDFDocumentProxy, progress: (v: number) => void): Promise<string> {
  return (await pageTexts(doc, progress)).join('\n\n') + '\n';
}

/** Browser-side JPEG re-encoder for compress(). */
export async function reencodeJpeg(jpeg: Uint8Array, maxPx: number, quality: number) {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(new Blob([jpeg as BlobPart], { type: 'image/jpeg' }));
  } catch {
    return null; // CMYK or otherwise undecodable JPEG: leave it alone
  }
  const s = Math.min(1, maxPx / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * s));
  const h = Math.max(1, Math.round(bmp.height * s));
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const blob = await c.convertToBlob({ type: 'image/jpeg', quality });
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width: w, height: h };
}
