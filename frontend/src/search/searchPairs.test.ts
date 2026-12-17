import { describe, it, expect } from 'vitest';
import { searchPairs } from './searchPairs';

const slug = (p: { from: string; to: string }) => `${p.from}>${p.to}`;

describe('searchPairs', () => {
  it('"word to pdf" → docx→pdf first', () => {
    expect(slug(searchPairs('word to pdf')[0])).toBe('docx>pdf');
  });
  it('"heic" lists heic targets popular first', () => {
    const r = searchPairs('heic');
    expect(r.length).toBeGreaterThan(5);
    expect(r.every((p) => p.from === 'heic' || p.to === 'heic')).toBe(true);
    expect(slug(r[0])).toBe('heic>jpg');
  });
  it('"jpg png" → jpg→png', () => {
    expect(slug(searchPairs('jpg png')[0])).toBe('jpg>png');
    expect(slug(searchPairs('JPEG to PNG')[0])).toBe('jpg>png');
  });
  it('aliases: excel, powerpoint, photo, ebook', () => {
    expect(slug(searchPairs('excel to pdf')[0])).toBe('xlsx>pdf');
    expect(slug(searchPairs('powerpoint pdf')[0])).toBe('pptx>pdf');
    expect(searchPairs('ebook').some((p) => p.from === 'epub' || p.to === 'epub')).toBe(true);
    expect(searchPairs('iphone photo to jpg').map(slug)).toContain('heic>jpg');
  });
  it('nonsense → []', () => {
    expect(searchPairs('qwzx blorp')).toEqual([]);
    expect(searchPairs('   ')).toEqual([]);
  });
});
