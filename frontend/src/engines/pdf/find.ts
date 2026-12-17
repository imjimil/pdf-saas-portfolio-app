import { clampBox, type Box } from '../../convert/placement';

export type FindPattern = 'words' | 'email' | 'phone' | 'card';

/** The slice of a PDF.js text item the finder needs. */
export interface TextItemLike {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
}

const PATTERNS = {
  email: /[^\s@]+@[^\s@]+\.[^\s@]+/g,
  phone: /\+?\d[\d\s().-]{7,}\d/g,
  card: /\b(?:\d[ -]?){13,19}\b/g,
} as const;

/** What to look for. `query` is used only for 'words' (case-insensitive, literal, any run of spaces matches any gap). `null` for a blank query. */
export function buildPattern(pattern: FindPattern, query: string): RegExp | null {
  if (pattern !== 'words') return new RegExp(PATTERNS[pattern]);
  const words = query.trim().split(/\s+/).filter(Boolean);
  return words.length ? new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*'), 'gi') : null;
}

/** One character of a line: which item it came from and where along the item it sits (user-space units). */
interface Char {
  item: Run;
  s0: number;
  s1: number;
}

/** A text item in its own frame: origin, the reading direction `u`, the up direction `v`, its height and char width. */
interface Run {
  ox: number;
  oy: number;
  ux: number;
  uy: number;
  vx: number;
  vy: number;
  h: number;
  charW: number;
}

const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;

function runOf({ str, transform: [a, b, c, d, e, f], width, height }: TextItemLike): Run {
  const along = Math.hypot(a, b) || 1;
  const up = Math.hypot(c, d) || 1;
  // Some PDFs report a zero height; the font size is the length of the transform's up vector.
  const h = height > 0 ? height : up;
  return { ox: e, oy: f, ux: a / along, uy: b / along, vx: c / up, vy: d / up, h, charW: str.length ? width / str.length : h / 2 };
}

/**
 * Text items joined into lines: same direction, same baseline, in reading order. A gap wider than a fifth of the
 * text height between two items reads as a space, so "Jane" + "Smith" laid out apart still matches "Jane Smith".
 */
function lines(items: TextItemLike[]): { text: string; chars: Char[] }[] {
  const out: { text: string; chars: Char[] }[] = [];
  let cur: { text: string; chars: Char[]; last: Run; end: number } | null = null;
  let breakNext = false;
  for (const it of items) {
    if (!it.str) {
      if (it.hasEOL) breakNext = true;
      continue;
    }
    const run = runOf(it);
    const len = it.str.length;
    const chars = Array.from(it.str, (_, k): Char => ({ item: run, s0: k * run.charW, s1: (k + 1) * run.charW }));
    let joined = false;
    if (cur && !breakNext) {
      const { last } = cur;
      const dx = run.ox - last.ox;
      const dy = run.oy - last.oy;
      const sameWay = near(run.ux, last.ux, 0.01) && near(run.uy, last.uy, 0.01);
      const offBaseline = Math.abs(dx * last.vx + dy * last.vy);
      const along = dx * last.ux + dy * last.uy; // where this item starts, measured along the line from the last one
      const gap = along - cur.end;
      if (sameWay && offBaseline < 0.5 * Math.max(run.h, last.h) && gap > -0.5 * last.h) {
        if (gap > 0.2 * last.h && !/\s$/.test(cur.text) && !/^\s/.test(it.str)) {
          cur.text += ' ';
          cur.chars.push({ item: last, s0: cur.end, s1: along });
        }
        cur.text += it.str;
        cur.chars.push(...chars);
        cur.last = run;
        cur.end = len * run.charW;
        joined = true;
      }
    }
    if (!joined) {
      if (cur) out.push(cur);
      cur = { text: it.str, chars, last: run, end: len * run.charW };
    }
    breakNext = !!it.hasEOL;
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Boxes (as `Box` fractions of the shown page) around every match on a page.
 * `toView` maps a user-space rect [x0, y0, x1, y1] to viewport pixels [ax, ay, bx, by].
 * Each box reaches a full character past the match on both sides and a little above and below the line:
 * character positions are estimated from the item's average width, and redaction must err on covering more.
 */
// shortcut: text drawn as single glyphs at arbitrary positions (some scanned-then-OCR'd PDFs) may still split; the panel tells people to draw a box when something isn't found.
export function matchBoxes(items: TextItemLike[], re: RegExp, toView: (r: number[]) => number[], vw: number, vh: number, page: number): Box[] {
  const boxes: Box[] = [];
  for (const { text, chars } of lines(items)) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) {
      if (!m[0].length) continue;
      const hit = chars.slice(m.index, m.index + m[0].length);
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (const { item: r, s0, s1 } of hit) {
        // A character's width either side, along the text, so rotated text is padded the right way too.
        for (const s of [s0 - r.charW, s1 + r.charW])
          for (const t of [-0.3 * r.h, 1.05 * r.h]) {
            const [px, py] = toView([r.ox + r.ux * s + r.vx * t, r.oy + r.uy * s + r.vy * t, 0, 0]);
            x0 = Math.min(x0, px);
            x1 = Math.max(x1, px);
            y0 = Math.min(y0, py);
            y1 = Math.max(y1, py);
          }
      }
      const pad = 1;
      boxes.push(clampBox({ page, x: (x0 - pad) / vw, y: (y0 - pad) / vh, w: (x1 - x0 + 2 * pad) / vw, h: (y1 - y0 + 2 * pad) / vh }, 0.005));
    }
  }
  return boxes;
}
