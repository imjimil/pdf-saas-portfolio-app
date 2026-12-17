import { clampBox, type Box } from '../../convert/placement';

export type FindPattern = 'words' | 'email' | 'phone' | 'card';

/** The slice of a PDF.js text item the finder needs. */
export interface TextItemLike {
  str: string;
  transform: number[];
  width: number;
  height: number;
}

const PATTERNS = {
  email: /[^\s@]+@[^\s@]+\.[^\s@]+/g,
  phone: /\+?\d[\d\s().-]{7,}\d/g,
  card: /\b(?:\d[ -]?){13,19}\b/g,
} as const;

/** What to look for. `query` is used only for 'words' (case-insensitive, literal). `null` for a blank query. */
export function buildPattern(pattern: FindPattern, query: string): RegExp | null {
  if (pattern !== 'words') return new RegExp(PATTERNS[pattern]);
  const words = query.trim();
  return words ? new RegExp(words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi') : null;
}

const PAD = 1;

/**
 * Boxes (as `Box` fractions of the shown page) around every match inside a single text item.
 * `toView` maps a user-space rect [x0, y0, x1, y1] to viewport pixels [ax, ay, bx, by], two corners in any order.
 */
// shortcut: matches that span two text items are missed; upgrade by joining items per line with their gaps.
export function matchBoxes(items: TextItemLike[], re: RegExp, toView: (r: number[]) => number[], vw: number, vh: number, page: number): Box[] {
  const boxes: Box[] = [];
  for (const { str, transform, width, height } of items) {
    if (!str) continue;
    const [, , , , e, f] = transform;
    re.lastIndex = 0;
    for (const m of str.matchAll(re)) {
      const start = m.index;
      const end = start + m[0].length;
      const [ax, ay, bx, by] = toView([e + (width * start) / str.length, f - 0.25 * height, e + (width * end) / str.length, f + height]);
      const x0 = Math.min(ax, bx) - PAD;
      const y0 = Math.min(ay, by) - PAD;
      boxes.push(clampBox({ page, x: x0 / vw, y: y0 / vh, w: (Math.max(ax, bx) + PAD - x0) / vw, h: (Math.max(ay, by) + PAD - y0) / vh }));
    }
  }
  return boxes;
}
