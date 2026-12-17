// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { parseSize, searchQuality, privateInfo } from './tools';

describe('parseSize', () => {
  it('long edge keeps aspect ratio and never upscales', () => {
    expect(parseSize('1080', 1600, 1200)).toEqual({ w: 1080, h: 810 });
    expect(parseSize('1080', 1200, 1600)).toEqual({ w: 810, h: 1080 });
    expect(parseSize('2048', 1600, 1200)).toBeNull();
  });
  it('percent', () => {
    expect(parseSize('50%', 1600, 1200)).toEqual({ w: 800, h: 600 });
    expect(parseSize('25%', 3, 3)).toEqual({ w: 1, h: 1 });
  });
});

describe('searchQuality', () => {
  const fake = (q: number, s: number) => Math.round(q * 4000 * s * s); // bigger with quality and scale
  it('finds the highest quality under the target', () => {
    const r = searchQuality(fake, 200_000, 85);
    expect(r.reached).toBe(true);
    expect(r.scale).toBe(1);
    expect(fake(r.quality, 1)).toBeLessThanOrEqual(200_000);
    expect(fake(r.quality + 1, 1)).toBeGreaterThan(200_000);
  });
  it('shrinks when quality alone is not enough, and gives up after 4 scales', () => {
    expect(searchQuality(fake, 100_000, 85).scale).toBeLessThan(1);
    let calls = 0;
    expect(searchQuality(() => (calls++, 1e9), 1, 85)).toEqual({ quality: 30, scale: 0.512, reached: false });
    expect(calls).toBeLessThanOrEqual(24);
  });
});

describe('privateInfo', () => {
  it('names what a photo carries', () => {
    const exif: Record<string, string> = { 'exif:GPSLatitude': '52/1', 'exif:Model': 'Pixel', 'exif:DateTimeOriginal': '2026:01:01' };
    expect(privateInfo((n) => exif[n] ?? null)).toEqual(['location', 'camera', 'date taken']);
    expect(privateInfo(() => null)).toEqual([]);
  });
});
