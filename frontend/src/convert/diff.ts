// Text and picture diffs for Compare. Pure: shared by the PDF engine (words) and the page (pixels).

export type DiffOp = { t: 'same' | 'add' | 'del'; s: string };

/** The most cells of LCS table one diff may fill: 4 million (two 2,000-token inputs), 16 MB. */
export const MAX_CELLS = 4_000_000;

/** Classic LCS diff over tokens. Within a change, removed tokens come before added ones. */
function lcsDiff(a: string[], b: string[]): DiffOp[] {
  const n = a.length;
  const m = b.length;
  const w = m + 1;
  // table[i * w + j] is the LCS length of a[i..] and b[j..].
  const table = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) table[i * w + j] = a[i] === b[j] ? table[(i + 1) * w + j + 1] + 1 : Math.max(table[(i + 1) * w + j], table[i * w + j + 1]);
  const ops: DiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) ops.push({ t: 'same', s: a[i++] }), j++;
    else if (j >= m || (i < n && table[(i + 1) * w + j] >= table[i * w + j + 1])) ops.push({ t: 'del', s: a[i++] });
    else ops.push({ t: 'add', s: b[j++] });
  }
  return ops;
}

/** Merges consecutive ops of one type, joining their tokens with `sep`. */
function merge(ops: DiffOp[], sep: string): DiffOp[] {
  const out: DiffOp[] = [];
  for (const op of ops) {
    const last = out.at(-1);
    if (last?.t === op.t) last.s += sep + op.s;
    else out.push({ ...op });
  }
  return out;
}

/** Word-level diff, with consecutive ops of the same type merged. Falls back to lines, then to the whole text, on huge pages. */
export function diffWords(a: string, b: string): DiffOp[] {
  const wa = a.split(/\s+/).filter(Boolean);
  const wb = b.split(/\s+/).filter(Boolean);
  if (wa.length * wb.length <= MAX_CELLS) return merge(lcsDiff(wa, wb), ' ');
  const la = a.split('\n');
  const lb = b.split('\n');
  if (la.length * lb.length <= MAX_CELLS) return merge(lcsDiff(la, lb), '\n');
  // shortcut: pages too big to diff at all are shown as wholly replaced; upgrade with a linear-space diff (Myers).
  return [...(a ? [{ t: 'del' as const, s: a }] : []), ...(b ? [{ t: 'add' as const, s: b }] : [])];
}

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** An RGBA mask the size of `a`: opaque-ish red where `b` differs by more than `threshold` in any channel, clear elsewhere. */
export function diffPixels(a: Pixels, b: Pixels, threshold = 40): { mask: Pixels; changed: number } {
  const mask = new Uint8ClampedArray(a.width * a.height * 4);
  let changed = 0;
  for (let y = 0; y < a.height; y++)
    for (let x = 0; x < a.width; x++) {
      const i = (y * a.width + x) * 4;
      const j = (y * b.width + x) * 4;
      const outside = x >= b.width || y >= b.height;
      if (outside || [0, 1, 2, 3].some((c) => Math.abs(a.data[i + c] - b.data[j + c]) > threshold)) {
        mask.set([255, 0, 0, 160], i);
        changed++;
      }
    }
  return { mask: { data: mask, width: a.width, height: a.height }, changed };
}
