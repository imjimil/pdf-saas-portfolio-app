// Where a box on a displayed page lands in PDF user space. No DOM: shared by the UI and the engines.

/** A box on a page as shown (rotation applied): fractions 0–1 of the shown width/height, origin top-left. */
export interface Box {
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Rotation = 0 | 90 | 180 | 270;

/** `view` is [x0, y0, x1, y1] of the CropBox in PDF user space (pdf-lib getCropBox, or PDF.js page.view). */
export interface PageGeom {
  view: [number, number, number, number];
  rotate: Rotation;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Any angle, snapped to the nearest quarter turn in 0–270. */
export function normRotation(angle: number): Rotation {
  return ((((Math.round(angle / 90) * 90) % 360) + 360) % 360) as Rotation;
}

/** The box in PDF user space (origin bottom-left, unrotated page). */
export function toUserSpace(b: Box, { view: [x0, y0, x1, y1], rotate }: PageGeom): Rect {
  const W = x1 - x0;
  const H = y1 - y0;
  switch (rotate) {
    case 0:
      return { x: x0 + b.x * W, y: y1 - (b.y + b.h) * H, w: b.w * W, h: b.h * H };
    case 90:
      return { x: x0 + b.y * W, y: y0 + b.x * H, w: b.h * W, h: b.w * H };
    case 180:
      return { x: x1 - (b.x + b.w) * W, y: y0 + b.y * H, w: b.w * W, h: b.h * H };
    case 270:
      return { x: x1 - (b.y + b.h) * W, y: y1 - (b.x + b.w) * H, w: b.h * W, h: b.w * H };
  }
}

/** pdf-lib `drawImage` options that show an upright image filling `r` on a page displayed with `rotate` (pdf-lib turns counterclockwise about x, y). */
export function imagePlacement(r: Rect, rotate: Rotation): { x: number; y: number; width: number; height: number; rotate: number } {
  switch (rotate) {
    case 0:
      return { x: r.x, y: r.y, width: r.w, height: r.h, rotate };
    case 90:
      return { x: r.x + r.w, y: r.y, width: r.h, height: r.w, rotate };
    case 180:
      return { x: r.x + r.w, y: r.y + r.h, width: r.w, height: r.h, rotate };
    case 270:
      return { x: r.x, y: r.y + r.h, width: r.h, height: r.w, rotate };
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Keeps a box inside the page with each side at least `min` of it. With `aspect` (w ÷ h, both as page fractions)
 * the box keeps that shape: both sides grow or shrink together, so a signature or a fixed-ratio crop never stretches.
 */
export function clampBox(b: Box, min = 0.02, aspect?: number): Box {
  let w: number;
  let h: number;
  if (aspect && aspect > 0) {
    // w ≤ 1 and h = w / aspect ≤ 1; both at least `min` when the shape allows it.
    const hi = Math.min(1, aspect);
    w = clamp(b.w, Math.min(hi, Math.max(min, min * aspect)), hi);
    h = w / aspect;
  } else {
    w = clamp(b.w, min, 1);
    h = clamp(b.h, min, 1);
  }
  return { page: b.page, x: clamp(b.x, 0, 1 - w), y: clamp(b.y, 0, 1 - h), w, h };
}

/** The largest box of the picture's shape (`aspect` = width ÷ height in pixels) centred inside `b`, on a page shown `pageW` × `pageH`. */
export function containBox(b: Box, aspect: number, pageW: number, pageH: number): Box {
  const bw = b.w * pageW;
  const bh = b.h * pageH;
  if (!(aspect > 0) || !(bw > 0) || !(bh > 0)) return b;
  if (bw / bh > aspect) {
    const w = (bh * aspect) / pageW;
    return { ...b, x: b.x + (b.w - w) / 2, w };
  }
  const h = bw / aspect / pageH;
  return { ...b, y: b.y + (b.h - h) / 2, h };
}
