import { describe, it, expect } from 'vitest';
import { PAIRS, ACTIONS, targetsFor, findPair, pairSlug, parsePairSlug, actionsFor, findAction, actionOutput } from './pairs';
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
    expect(via.via).toBe('jpg');
    expect(via.options?.map((o) => o.key)).toEqual(findPair('jpg', 'pdf')!.options!.map((o) => o.key));
  });
});

describe('photo-friendly routes', () => {
  it('camera photos reach PDF through JPG (small files); images that may be transparent through PNG', () => {
    for (const f of ['heic', 'avif', 'jxl', 'jp2', 'dng', 'cr2', 'nef', 'arw']) expect(findPair(f, 'pdf')?.via, f).toBe('jpg');
    for (const f of ['webp', 'gif', 'tiff', 'bmp', 'psd', 'svg']) expect(findPair(f, 'pdf')?.via, f).toBe('png');
  });
  it('animated → still image pairs say only the first frame is kept', () => {
    for (const f of ['gif', 'webp']) for (const t of ['png', 'jpg']) expect(findPair(f, t)?.note, `${f}→${t}`).toMatch(/first frame/i);
    expect(findPair('gif', 'webp')?.note ?? '').not.toMatch(/first frame/i);
  });
});

describe('action registry', () => {
  it('every action accepts known formats', () => {
    for (const a of ACTIONS) {
      expect(a.accepts.length, a.id).toBeGreaterThan(0);
      for (const f of a.accepts) expect(FORMATS[f], `${a.id} accepts ${f}`).toBeTruthy();
    }
  });
  it('PDF actions are listed on the PDF page in their original order', () => {
    expect(actionsFor('pdf').map((a) => a.id)).toEqual(['merge', 'split', 'organize', 'sign', 'redact', 'fill-form', 'compress', 'protect', 'unlock', 'watermark', 'page-numbers']);
    expect(actionsFor('pdf').every((a) => a.engine === 'pdf' && a.page === 'pdf')).toBe(true);
    expect(findAction('organize')?.panel).toBe('pages');
  });
  it('image tools keep the format, except HEIC which becomes JPG', () => {
    expect(actionsFor('jpg').map((a) => a.id)).toEqual(['remove-background', 'upscale', 'resize', 'crop', 'compress-image', 'strip-metadata', 'rotate']);
    expect(actionsFor('heic').map((a) => actionOutput(a, 'heic'))).toEqual(['jpg', 'jpg', 'jpg', 'jpg']);
    expect(actionsFor('dng')).toEqual([]); // RAW can't be written back
  });
  it('output format defaults to the input format', () => {
    expect(actionOutput(findAction('merge')!, 'pdf')).toBe('pdf');
    expect(actionOutput({ ...findAction('merge')!, output: { heic: 'jpg' } }, 'heic')).toBe('jpg');
  });
});
