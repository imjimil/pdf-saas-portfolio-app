import { describe, it, expect } from 'vitest';
import { PAIRS, ACTIONS, targetsFor, findPair, pairSlug, parsePairSlug } from './pairs';
import { FORMATS } from '../formats/formats';
import type { Pair } from './types';

describe('pair registry', () => {
  it('has no duplicate pairs', () => {
    const slugs = PAIRS.map(pairSlug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(new Set(ACTIONS.map((a) => a.id)).size).toBe(ACTIONS.length);
  });
  it('every pair references known formats and a known via', () => {
    for (const p of PAIRS) {
      expect(FORMATS[p.from], p.from).toBeTruthy();
      expect(FORMATS[p.to], p.to).toBeTruthy();
      expect(p.from).not.toBe(p.to);
      if (p.via) {
        expect(findPair(p.from, p.via), `${pairSlug(p)} first leg`).toBeTruthy();
        expect(findPair(p.via, p.to), `${pairSlug(p)} second leg`).toBeTruthy();
      }
    }
  });
  it('slug round-trips', () => {
    const p: Pair = { from: 'heic', to: 'jpg', engine: 'image', maxMB: 80 };
    expect(pairSlug(p)).toBe('heic-to-jpg');
    for (const q of PAIRS) expect(parsePairSlug(pairSlug(q))).toBe(q);
    expect(parsePairSlug('nope-to-nothing')).toBeUndefined();
  });
  it('targetsFor puts popular first', () => {
    const list: Pair[] = [
      { from: 'png', to: 'bmp', engine: 'image', maxMB: 1 },
      { from: 'png', to: 'jpg', engine: 'image', maxMB: 1, popular: true },
      { from: 'png', to: 'avif', engine: 'image', maxMB: 1 },
      { from: 'jpg', to: 'png', engine: 'image', maxMB: 1, popular: true },
    ];
    expect(targetsFor('png', list).map((p) => p.to)).toEqual(['jpg', 'avif', 'bmp']);
  });

  it('a via pair shows its final leg options', () => {
    const via = PAIRS.find((p) => p.from === 'heic' && p.to === 'pdf')!;
    expect(via.via).toBe('png');
    expect(via.options?.map((o) => o.key)).toEqual(findPair('png', 'pdf')!.options!.map((o) => o.key));
  });
});
