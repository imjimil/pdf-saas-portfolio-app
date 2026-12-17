import { describe, it, expect } from 'vitest';
import { diffWords, diffPixels, MAX_CELLS } from './diff';

describe('diffWords', () => {
  it('finds a changed word and merges runs', () => {
    expect(diffWords('The rent is 500 dollars', 'The rent is 650 dollars a month')).toEqual([
      { t: 'same', s: 'The rent is' },
      { t: 'del', s: '500' },
      { t: 'add', s: '650' },
      { t: 'same', s: 'dollars' },
      { t: 'add', s: 'a month' },
    ]);
  });
  it('identical and empty', () => {
    expect(diffWords('a b  c', 'a b c')).toEqual([{ t: 'same', s: 'a b c' }]);
    expect(diffWords('', '')).toEqual([]);
    expect(diffWords('', 'new page')).toEqual([{ t: 'add', s: 'new page' }]);
  });
  it('falls back instead of freezing on huge pages', () => {
    const big = (w: string) => Array.from({ length: Math.ceil(Math.sqrt(MAX_CELLS)) + 10 }, () => w).join(' ');
    const t0 = performance.now();
    const ops = diffWords(big('x'), big('y'));
    expect(performance.now() - t0).toBeLessThan(2000);
    expect(ops.map((o) => o.t)).toEqual(['del', 'add']);
  });
  it('diffs by line when the words are too many but the lines are not', () => {
    const lines = (n: number, tag: string) => Array.from({ length: n }, (_, i) => `${tag}${i} w w w w w w w w w w w w w w w w w w w w`).join('\n');
    const a = `${lines(1900, 'a')}\nsame line`;
    const b = `${lines(1900, 'b')}\nsame line`;
    const ops = diffWords(a, b);
    expect(ops.at(-1)).toEqual({ t: 'same', s: 'same line' });
  });
});

describe('diffPixels', () => {
  const img = (w: number, h: number, rgb: [number, number, number]) => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) data.set([...rgb, 255], i * 4);
    return { data, width: w, height: h };
  };
  it('marks only pixels that differ beyond the threshold', () => {
    const a = img(2, 1, [255, 255, 255]);
    const b = img(2, 1, [255, 255, 255]);
    b.data.set([0, 0, 0, 255], 4); // second pixel turns black
    const { mask, changed } = diffPixels(a, b);
    expect(changed).toBe(1);
    expect([...mask.data]).toEqual([0, 0, 0, 0, 255, 0, 0, 160]);
    expect(diffPixels(a, img(2, 1, [250, 250, 250])).changed).toBe(0);
  });
  it('counts pixels outside the other image as changed', () => {
    expect(diffPixels(img(2, 2, [0, 0, 0]), img(1, 1, [0, 0, 0])).changed).toBe(3);
  });
});
