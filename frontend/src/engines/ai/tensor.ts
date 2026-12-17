// Pixel work for the AI tools, as plain functions over typed arrays: no DOM, no ONNX, so it runs (and is tested) in Node.
import { MAX_PIXELS } from '../../convert/canvas';
import { ConvertError } from '../../convert/errors';

/** The square size the background-removal model expects. */
export const CUTOUT_SIZE = 1024;
/** Upscaling works on tiles: the core is this many input pixels... */
export const TILE = 192;
/** ...plus this much context on every side, so tile edges don't show seams. */
export const PAD = 16;

const MEAN = [0.485, 0.456, 0.406];

/** RGBA (w*h*4) → Float32 CHW [3,h,w] with rembg's ISNet normalisation: v / max(all RGB values, 1e-6) − mean (std is 1). */
export function cutoutInput(rgba: Uint8ClampedArray, w: number, h: number): Float32Array {
  const n = w * h;
  let max = 1e-6;
  for (let i = 0; i < n; i++) max = Math.max(max, rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
  const out = new Float32Array(3 * n);
  for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) out[c * n + i] = rgba[i * 4 + c] / max - MEAN[c];
  return out;
}

/** Model output (h*w floats) → white RGBA whose alpha is the min-max normalised mask (0–255), ready to resize with a canvas. */
export function maskToRgba(out: Float32Array, w: number, h: number): Uint8ClampedArray {
  const n = w * h;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < n; i++) {
    min = Math.min(min, out[i]);
    max = Math.max(max, out[i]);
  }
  const range = max - min || 1;
  const rgba = new Uint8ClampedArray(n * 4).fill(255);
  for (let i = 0; i < n; i++) rgba[i * 4 + 3] = Math.round(((out[i] - min) / range) * 255);
  return rgba;
}

/** RGBA → Float32 CHW [3,h,w] in 0–1 (Real-ESRGAN input). */
export function rgbInput(rgba: Uint8ClampedArray, w: number, h: number): Float32Array {
  const n = w * h;
  const out = new Float32Array(3 * n);
  for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) out[c * n + i] = rgba[i * 4 + c] / 255;
  return out;
}

/** Float32 CHW [3,h,w] 0–1 → opaque RGBA, clamped and rounded. */
export function rgbOutput(chw: Float32Array, w: number, h: number): Uint8ClampedArray {
  const n = w * h;
  const rgba = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) rgba[i * 4 + c] = chw[c * n + i] * 255; // Uint8ClampedArray clamps and rounds
    rgba[i * 4 + 3] = 255;
  }
  return rgba;
}

export interface Tile {
  /** The core: what this tile contributes to the result. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** The core plus context, clamped to the image: what the model is given. */
  px: number;
  py: number;
  pw: number;
  ph: number;
}

/** Covers w×h with core tiles of `tile` (the last ones smaller), row by row; each is padded by `pad` and clamped to the image. */
export function tiles(w: number, h: number, tile = TILE, pad = PAD): Tile[] {
  const out: Tile[] = [];
  for (let y = 0; y < h; y += tile)
    for (let x = 0; x < w; x += tile) {
      const [cw, ch] = [Math.min(tile, w - x), Math.min(tile, h - y)];
      const [px, py] = [Math.max(0, x - pad), Math.max(0, y - pad)];
      out.push({ x, y, w: cw, h: ch, px, py, pw: Math.min(w, x + cw + pad) - px, ph: Math.min(h, y + ch + pad) - py });
    }
  return out;
}

/** Copies the alpha of `alpha` (RGBA, same size) into `rgba` in place. Returns rgba. */
export function mergeAlpha(rgba: Uint8ClampedArray, alpha: Uint8ClampedArray): Uint8ClampedArray {
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = alpha[i];
  return rgba;
}

/** Multiplies `rgba`'s alpha by `mask`'s (RGBA, same size) in place, so what was already clear stays clear. Returns rgba. */
export function multiplyAlpha(rgba: Uint8ClampedArray, mask: Uint8ClampedArray): Uint8ClampedArray {
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = (rgba[i] * mask[i]) / 255;
  return rgba;
}

/** True for a GIF that holds an animation: more than one image in the file. */
export function isAnimatedGif(bytes: Uint8Array): boolean {
  if (bytes[0] !== 0x47 || bytes[1] !== 0x49 || bytes[2] !== 0x46) return false;
  // shortcut: counts image-descriptor bytes after a graphic control block, which may over-count on rare files; only used to add a note.
  let frames = 0;
  for (let i = 0; i + 9 < bytes.length; i++) if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 0x04 && bytes[i + 7] === 0x00 && bytes[i + 8] === 0x2c && ++frames > 1) return true;
  return false;
}

/** True when any pixel is not fully opaque. */
export function hasAlpha(rgba: Uint8ClampedArray): boolean {
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) return true;
  return false;
}

/** Refuses an upscale whose result would be more pixels than a canvas can safely hold. */
export function checkUpscale(w: number, h: number, scale: 2 | 4): void {
  if (w * scale * (h * scale) > MAX_PIXELS) throw new ConvertError('too-large', `This image is too big to upscale ${scale}×. Try 2×, or a smaller image.`);
}
