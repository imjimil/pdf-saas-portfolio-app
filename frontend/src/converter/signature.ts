/** localStorage key for a signature the person chose to remember (a PNG data URL). */
export const SAVED_KEY = 'burrow-signature';

const INK_THRESHOLD = 16;

/**
 * The smallest box around the ink (alpha above the threshold), grown by `pad` and clamped to the canvas,
 * so a signature isn't a small scrawl in a big empty image. `null` when nothing is drawn.
 */
export function inkBounds(alpha: Uint8ClampedArray, width: number, height: number, pad = 8): { x: number; y: number; w: number; h: number } | null {
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (alpha[y * width + x] > INK_THRESHOLD) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  x0 = Math.max(0, x0 - pad);
  y0 = Math.max(0, y0 - pad);
  x1 = Math.min(width - 1, x1 + pad);
  y1 = Math.min(height - 1, y1 + pad);
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Reads the remembered signature, if any. Storage can be blocked (private modes), which counts as none. */
export function readSaved(): string | null {
  try {
    return localStorage.getItem(SAVED_KEY);
  } catch {
    return null;
  }
}

export function writeSaved(dataUrl: string | null): void {
  try {
    if (dataUrl) localStorage.setItem(SAVED_KEY, dataUrl);
    else localStorage.removeItem(SAVED_KEY);
  } catch {
    // Nothing to remember it with; the signature still works for this visit.
  }
}

/**
 * A photo or scan of a signature on paper has a white background that would blank out the page under it:
 * turn light pixels transparent and keep dark ones. Leaves images that already have transparency alone.
 * `rgba` is changed in place; returns whether it was.
 */
export function whiteToAlpha(rgba: Uint8ClampedArray): boolean {
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) return false;
  for (let i = 0; i < rgba.length; i += 4) {
    const darkness = 255 - Math.min(rgba[i], rgba[i + 1], rgba[i + 2]);
    rgba[i + 3] = Math.min(255, Math.max(0, ((darkness - 25) * 255) / 130));
  }
  return true;
}
