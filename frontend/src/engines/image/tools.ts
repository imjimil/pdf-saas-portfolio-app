// Pure helpers for the image tools: no ImageMagick import, so they run (and are tested) in Node.

/** The size a resize choice gives: a long-edge pixel count (`'1600'`) or a percent (`'50%'`). `null` when it wouldn't be smaller. */
export function parseSize(choice: string, w: number, h: number): { w: number; h: number } | null {
  const factor = choice.endsWith('%') ? parseFloat(choice) / 100 : parseFloat(choice) / Math.max(w, h);
  if (!(factor > 0) || factor >= 1) return null;
  return { w: Math.max(1, Math.round(w * factor)), h: Math.max(1, Math.round(h * factor)) };
}

const MIN_QUALITY = 30;
const SCALES = [1, 0.8, 0.64, 0.512];

/**
 * Finds the highest JPEG/WebP quality whose output fits `target` bytes, shrinking the image a step at a time
 * when even the lowest quality is too big. At most 6 probes per scale, 24 in all.
 */
export function searchQuality(
  sizeAt: (quality: number, scale: number) => number,
  target: number,
  start: number,
): { quality: number; scale: number; reached: boolean } {
  for (const scale of SCALES) {
    let lo = MIN_QUALITY;
    let hi = Math.max(start, MIN_QUALITY);
    let best: number | undefined;
    for (let probes = 0; probes < 6 && lo <= hi; probes++) {
      const mid = (lo + hi) >> 1;
      if (sizeAt(mid, scale) <= target) [best, lo] = [mid, mid + 1];
      else hi = mid - 1;
    }
    if (best !== undefined) return { quality: best, scale, reached: true };
  }
  return { quality: MIN_QUALITY, scale: SCALES[SCALES.length - 1], reached: false };
}

/** Which private details a photo carries, from a reader of its EXIF attributes. */
export function privateInfo(attr: (name: string) => string | null): string[] {
  const found: string[] = [];
  if (attr('exif:GPSLatitude')) found.push('location');
  if (attr('exif:Make') || attr('exif:Model')) found.push('camera');
  if (attr('exif:DateTimeOriginal')) found.push('date taken');
  return found;
}
