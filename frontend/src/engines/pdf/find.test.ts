// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { buildPattern, matchBoxes } from './find';

const item = (str: string, x: number, y: number) => ({ str, transform: [1, 0, 0, 1, x, y], width: str.length * 6, height: 10 });
const upright = (r: number[]) => [r[0], 400 - r[1], r[2], 400 - r[3]]; // 300 × 400 page, no rotation

describe('buildPattern', () => {
  it('escapes words and finds every match', () => {
    expect('a.b A.B axb'.match(buildPattern('words', 'a.b')!)).toEqual(['a.b', 'A.B']);
    expect(buildPattern('words', '  ')).toBeNull();
    expect('mail alice@example.com or bob@x.io'.match(buildPattern('email', '')!)).toEqual(['alice@example.com', 'bob@x.io']);
    expect('card 4111 1111 1111 1111 ok'.match(buildPattern('card', '')!)?.[0].trim()).toBe('4111 1111 1111 1111');
    expect('call +1 (555) 010-9999 now'.match(buildPattern('phone', '')!)?.[0]).toBe('+1 (555) 010-9999');
  });
});

describe('matchBoxes', () => {
  it('boxes the matched characters only', () => {
    const [b] = matchBoxes([item('Hi alice@example.com', 50, 300)], buildPattern('email', '')!, upright, 300, 400, 2);
    expect(b.page).toBe(2);
    expect(b.x * 300).toBeCloseTo(50 + 3 * 6 - 1, 5);
    expect((b.x + b.w) * 300).toBeCloseTo(50 + 20 * 6 + 1, 5);
    expect(b.y * 400).toBeCloseTo(400 - 310 - 1, 5);
  });
  it('maps through a rotated viewport', () => {
    const rotated = (r: number[]) => [r[1], r[0], r[3], r[2]]; // a 90° turn swaps axes
    const [b] = matchBoxes([item('secret', 10, 20)], buildPattern('words', 'secret')!, rotated, 400, 300, 0);
    expect(b.x * 400).toBeCloseTo(20 - 2.5 - 1, 5);
  });
  it('no match, no boxes', () => {
    expect(matchBoxes([item('nothing here', 0, 0)], buildPattern('email', '')!, upright, 300, 400, 0)).toEqual([]);
  });
});
