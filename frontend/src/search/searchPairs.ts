import { FORMATS, formatByExt } from '../formats/formats';
import { PAIRS, targetsFor } from '../convert/pairs';
import type { Pair } from '../convert/types';

/** Everyday words people type for formats, best guess first. */
const ALIASES: Record<string, string[]> = {
  word: ['docx', 'doc'], excel: ['xlsx', 'xls'], powerpoint: ['pptx', 'ppt'], keynote: ['pptx'],
  image: ['jpg', 'png'], picture: ['jpg', 'png'], photo: ['heic', 'jpg'], iphone: ['heic'], ios: ['heic'],
  ebook: ['epub'], kindle: ['epub'], book: ['epub'], spreadsheet: ['xlsx'], sheet: ['xlsx'], table: ['csv', 'xlsx'],
  text: ['txt'], markdown: ['md'], web: ['html'], webpage: ['html'], raw: ['dng', 'cr2', 'nef', 'arw'],
  icon: ['ico'], notebook: ['ipynb'], jupyter: ['ipynb'], acrobat: ['pdf'], latex: ['latex'], tex: ['latex'],
};
const STOP = new Set(['convert', 'converter', 'file', 'files', 'a', 'an', 'the', 'my', 'from', 'format', 'online', 'free', 'into', 'in', 'as']);
const SPLIT = /\s+(?:to|into|→|->|2)\s+|\s*(?:→|->)\s*/;

/** Format ids a single word can mean. */
function formatsFor(word: string): string[] {
  const w = word.replace(/^\./, '');
  const out = new Set<string>(ALIASES[w] ?? []);
  if (FORMATS[w]) out.add(w);
  const byExt = formatByExt(w);
  if (byExt) out.add(byExt.id);
  for (const f of Object.values(FORMATS)) if (f.label.toLowerCase() === w) out.add(f.id);
  return [...out];
}

const resolve = (part: string) =>
  part.split(/[\s,]+/).filter((w) => w && !STOP.has(w)).map(formatsFor).filter((s) => s.length);

/** "heic to jpg", "heic jpg", "jpg", "word to pdf" → matching pairs, most useful first. */
export function searchPairs(query: string): Pair[] {
  const q = query.toLowerCase().trim();
  if (!q) return [];
  let from: string[];
  let to: string[] | undefined;
  const sides = q.split(SPLIT);
  if (sides.length >= 2) {
    from = resolve(sides[0]).flat();
    to = resolve(sides.slice(1).join(' ')).flat();
  } else {
    const words = resolve(q);
    if (!words.length) return [];
    from = words[0];
    to = words.length > 1 ? words.at(-1) : undefined;
  }
  if (!from.length && !to?.length) return [];

  if (to?.length && from.length) {
    const rank = (p: Pair) => from.indexOf(p.from) * 10 + to!.indexOf(p.to);
    return PAIRS.filter((p) => from.includes(p.from) && to!.includes(p.to)).sort((a, b) => Number(!!b.popular) - Number(!!a.popular) || rank(a) - rank(b));
  }
  // One side only: what it converts into, then what converts into it.
  const ids = from.length ? from : to!;
  const outs = ids.flatMap((id) => targetsFor(id));
  const ins = PAIRS.filter((p) => ids.includes(p.to) && !outs.includes(p)).sort((a, b) => Number(!!b.popular) - Number(!!a.popular));
  return [...outs, ...ins];
}
