import { describe, it, expect } from 'vitest';
import { inkBounds, whiteToAlpha } from './signature';

const canvas = (w: number, h: number, ink: [number, number][]) => {
  const a = new Uint8ClampedArray(w * h);
  for (const [x, y] of ink) a[y * w + x] = 255;
  return a;
};

describe('inkBounds', () => {
  it('trims to the ink plus padding, clamped to the canvas', () => {
    expect(inkBounds(canvas(100, 50, [[20, 10], [60, 30]]), 100, 50)).toEqual({ x: 12, y: 2, w: 57, h: 37 });
    expect(inkBounds(canvas(100, 50, [[2, 2]]), 100, 50)).toEqual({ x: 0, y: 0, w: 11, h: 11 });
  });
  it('returns null for an empty canvas', () => {
    expect(inkBounds(new Uint8ClampedArray(100 * 50), 100, 50)).toBeNull();
  });
});

describe('whiteToAlpha', () => {
  it('turns paper transparent and keeps ink', () => {
    const px = new Uint8ClampedArray([255, 255, 255, 255, 228, 228, 228, 255, 20, 20, 30, 255]);
    expect(whiteToAlpha(px)).toBe(true);
    expect([px[3], px[7], px[11]]).toEqual([0, expect.any(Number), 255]);
    expect(px[7]).toBeLessThan(16); // scanner-grey paper is not ink
  });
  it('leaves an image that already has transparency alone', () => {
    const px = new Uint8ClampedArray([255, 255, 255, 0, 10, 10, 10, 255]);
    expect(whiteToAlpha(px)).toBe(false);
    expect(Array.from(px)).toEqual([255, 255, 255, 0, 10, 10, 10, 255]);
  });
});
