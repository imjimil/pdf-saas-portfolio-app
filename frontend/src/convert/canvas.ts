/** iOS Safari refuses canvases above about 16.7 million pixels (they draw blank); stay under it everywhere. */
export const MAX_PIXELS = 16_000_000;

/** The scale to draw a width × height image at: the one asked for, lowered only as far as the limit needs. */
export function fitScale(width: number, height: number, scale: number): number {
  const area = width * height * scale * scale;
  return area <= MAX_PIXELS ? scale : scale * Math.sqrt(MAX_PIXELS / area);
}
