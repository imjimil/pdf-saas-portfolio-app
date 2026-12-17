// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { cutoutInput, maskToRgba, rgbInput, rgbOutput, tiles, mergeAlpha, hasAlpha, checkUpscale } from './tensor';

const px = (...rgba: number[]) => new Uint8ClampedArray(rgba);

describe('tensors', () => {
  it('cutoutInput divides by the max value and subtracts the mean, channel-first', () => {
    const t = cutoutInput(px(200, 100, 0, 255, 0, 0, 0, 255), 2, 1); // max is 200
    expect([...t].map((v) => +v.toFixed(4))).toEqual([0.515, -0.485, 0.044, -0.456, -0.406, -0.406]); // 1 − .485, 0 − .485, .5 − .456, …
  });
  it('maskToRgba normalises min..max to 0..255', () => {
    expect([...maskToRgba(new Float32Array([0.2, 0.6, 1.0]), 3, 1)]).toEqual([255, 255, 255, 0, 255, 255, 255, 128, 255, 255, 255, 255]);
  });
  it('rgb round trip clamps and rounds', () => {
    const t = rgbInput(px(255, 0, 51, 255), 1, 1);
    expect([...t].map((v) => +v.toFixed(6))).toEqual([1, 0, 0.2]); // Float32, so compare to 6 places
    expect([...rgbOutput(new Float32Array([1.2, -0.1, 0.2]), 1, 1)]).toEqual([255, 0, 51, 255]);
  });
});

describe('tiles', () => {
  it('covers the image exactly once, with clamped padding', () => {
    const t = tiles(400, 200, 192, 16);
    expect(t.map(({ x, y, w, h }) => [x, y, w, h])).toEqual([[0, 0, 192, 192], [192, 0, 192, 192], [384, 0, 16, 192], [0, 192, 192, 8], [192, 192, 192, 8], [384, 192, 16, 8]]);
    expect(t[1]).toMatchObject({ px: 176, py: 0, pw: 224, ph: 200 });
    expect(t.reduce((n, r) => n + r.w * r.h, 0)).toBe(400 * 200);
  });
});

describe('alpha and limits', () => {
  it('mergeAlpha and hasAlpha', () => {
    expect([...mergeAlpha(px(1, 2, 3, 255), px(9, 9, 9, 40))]).toEqual([1, 2, 3, 40]);
    expect([hasAlpha(px(0, 0, 0, 255)), hasAlpha(px(0, 0, 0, 254))]).toEqual([false, true]);
  });
  it('checkUpscale refuses outputs over MAX_PIXELS', () => {
    expect(() => checkUpscale(2000, 2000, 2)).not.toThrow(); // 16,000,000 exactly
    expect(() => checkUpscale(3000, 3000, 4)).toThrow('This image is too big to upscale 4×. Try 2×, or a smaller image.');
  });
});
