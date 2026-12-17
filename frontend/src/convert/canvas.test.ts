import { describe, it, expect } from 'vitest';
import { fitScale, MAX_PIXELS } from './canvas';

describe('fitScale', () => {
  it('keeps renders under the iOS canvas limit', () => {
    const s = fitScale(842, 1191, 300 / 72); // A3 at 300 dpi ≈ 17.4 MP
    expect(842 * s * 1191 * s).toBeLessThanOrEqual(MAX_PIXELS);
    expect(s * 72).toBeGreaterThan(280); // just under 300 dpi, not a big drop
    expect(fitScale(5000, 5000, 1) * 5000).toBe(4000);
  });
  it('leaves small renders alone', () => {
    expect(fitScale(595, 842, 2)).toBe(2);
  });
});
