// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { buildPattern, matchBoxes, type TextItemLike } from './find';

const item = (str: string, x: number, y: number, extra: Partial<TextItemLike> = {}): TextItemLike => ({ str, transform: [10, 0, 0, 10, x, y], width: str.length * 6, height: 10, ...extra });
const upright = (r: number[]) => [r[0], 400 - r[1], r[2], 400 - r[3]]; // 300 × 400 page, no rotation
const px = (b: { x: number; y: number; w: number; h: number }) => ({ x0: b.x * 300, x1: (b.x + b.w) * 300, y0: b.y * 400, y1: (b.y + b.h) * 400 });

describe('buildPattern', () => {
  it('escapes words and finds every match', () => {
    expect('a.b A.B axb'.match(buildPattern('words', 'a.b')!)).toEqual(['a.b', 'A.B']);
    expect(buildPattern('words', '  ')).toBeNull();
    expect('mail alice@example.com or bob@x.io'.match(buildPattern('email', '')!)).toEqual(['alice@example.com', 'bob@x.io']);
    expect('card 4111 1111 1111 1111 ok'.match(buildPattern('card', '')!)?.[0].trim()).toBe('4111 1111 1111 1111');
    expect('call +1 (555) 010-9999 now'.match(buildPattern('phone', '')!)?.[0]).toBe('+1 (555) 010-9999');
  });
  it('lets any spacing between words match', () => {
    expect('Jane   Smith and JaneSmith'.match(buildPattern('words', 'jane smith')!)).toEqual(['Jane   Smith', 'JaneSmith']);
  });
});

describe('matchBoxes', () => {
  it('covers the match with a character to spare on each side', () => {
    const [b] = matchBoxes([item('Hi alice@example.com', 50, 300)], buildPattern('email', '')!, upright, 300, 400, 2);
    expect(b.page).toBe(2);
    const p = px(b);
    // "alice…" starts at char 3 and ends after char 20; each char is 6 wide; 1 char + 1 pt either side.
    expect(p.x0).toBeCloseTo(50 + 2 * 6 - 1, 5);
    expect(p.x1).toBeCloseTo(50 + 21 * 6 + 1, 5);
    // Above the cap height and below the descenders: baseline 300, 10 pt text.
    expect(p.y0).toBeCloseTo(400 - (300 + 10.5) - 1, 5);
    expect(p.y1).toBeCloseTo(400 - (300 - 3) + 1, 5);
  });
  it('finds a name split across text items, one word or one letter each', () => {
    const words = [item('Jane', 20, 300), item('Smith', 20 + 4 * 6 + 4, 300)];
    const letters = Array.from('Jane Smith', (ch, i) => item(ch, 20 + i * 6, 200));
    const re = buildPattern('words', 'Jane Smith')!;
    const [a] = matchBoxes(words, re, upright, 300, 400, 0);
    expect(px(a).x0).toBeLessThan(20);
    expect(px(a).x1).toBeGreaterThan(20 + 4 * 6 + 4 + 5 * 6);
    const [b] = matchBoxes(letters, re, upright, 300, 400, 0);
    expect(px(b).x1).toBeGreaterThan(20 + 10 * 6);
  });
  it('keeps separate lines apart', () => {
    const items = [item('Jane', 20, 300, { hasEOL: true }), item('Smith', 20, 280)];
    expect(matchBoxes(items, buildPattern('words', 'Jane Smith')!, upright, 300, 400, 0)).toEqual([]);
  });
  it('uses the font size when the item has no height', () => {
    const [b] = matchBoxes([item('secret', 10, 300, { height: 0 })], buildPattern('words', 'secret')!, upright, 300, 400, 0);
    expect(px(b).y1 - px(b).y0).toBeGreaterThan(13);
  });
  it('follows rotated text', () => {
    // Text running up the page: reading direction is +y, "up" is −x.
    const up: TextItemLike = { str: 'secret', transform: [0, 10, -10, 0, 100, 50], width: 36, height: 10 };
    const [b] = matchBoxes([up], buildPattern('words', 'secret')!, upright, 300, 400, 0);
    const p = px(b);
    expect(p.x1 - p.x0).toBeLessThan(20); // narrow across the text
    expect(p.y1 - p.y0).toBeGreaterThan(36); // long along it
  });
  it('maps through a rotated viewport', () => {
    const rotated = (r: number[]) => [r[1], r[0], r[3], r[2]]; // a 90° turn swaps axes
    const [b] = matchBoxes([item('secret', 10, 20)], buildPattern('words', 'secret')!, rotated, 400, 300, 0);
    expect(b.x * 400).toBeCloseTo(20 - 3 - 1, 5);
  });
  it('no match, no boxes', () => {
    expect(matchBoxes([item('nothing here', 0, 0)], buildPattern('email', '')!, upright, 300, 400, 0)).toEqual([]);
  });
});
