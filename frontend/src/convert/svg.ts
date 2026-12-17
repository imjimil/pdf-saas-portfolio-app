import { ConvertError } from './errors';
import { fitScale } from './canvas';
import type { InputFile } from './types';

const PX: Record<string, number> = { '': 1, px: 1, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, pt: 96 / 72, pc: 16 };
const MAX_SIDE = 8192;

function length(v: string | null): number | null {
  const m = v?.trim().match(/^([\d.]+)\s*(px|in|cm|mm|pt|pc)?$/);
  return m ? Number(m[1]) * PX[m[2] ?? ''] : null;
}

/** The size an SVG asks to be drawn at, in CSS pixels. */
export function svgSize(text: string): { width: number; height: number } | null {
  const root = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
  if (root.localName !== 'svg') return null;
  const vb = root.getAttribute('viewBox')?.split(/[\s,]+/).map(Number);
  const ratio = vb && vb[2] > 0 && vb[3] > 0 ? vb[2] / vb[3] : null;
  let w = length(root.getAttribute('width'));
  let h = length(root.getAttribute('height'));
  if (w && !h && ratio) h = w / ratio;
  if (h && !w && ratio) w = h * ratio;
  if (!w || !h) [w, h] = vb && ratio ? [vb[2], vb[3]] : [300, 150]; // 300 × 150 is the browser default
  return { width: Math.round(w), height: Math.round(h) };
}

/**
 * Renders an SVG to PNG with the browser's own SVG engine (main thread only: workers can't decode SVG).
 * As an <img>, the SVG runs no scripts and loads nothing from the network.
 */
export async function rasterizeSvg(f: InputFile): Promise<InputFile> {
  const size = svgSize(new TextDecoder().decode(f.bytes));
  if (!size) throw new ConvertError('corrupt', `${f.name} isn't a valid SVG file.`);
  const s = fitScale(size.width, size.height, Math.min(1, MAX_SIDE / Math.max(size.width, size.height)));
  const url = URL.createObjectURL(new Blob([f.bytes], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw new ConvertError('corrupt', `${f.name} couldn't be drawn. It may be damaged.`);
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(size.width * s));
    canvas.height = Math.max(1, Math.round(size.height * s));
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
    if (!blob) throw new ConvertError('out-of-memory');
    return { name: f.name, bytes: await blob.arrayBuffer() };
  } finally {
    URL.revokeObjectURL(url);
  }
}
