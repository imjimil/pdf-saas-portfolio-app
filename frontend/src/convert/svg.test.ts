import { describe, it, expect } from 'vitest';
import { svgSize } from './svg';

const svg = (attrs: string) => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}><rect width="1" height="1"/></svg>`;

describe('svgSize', () => {
  it('uses width and height in px or user units', () => {
    expect(svgSize(svg('width="320" height="200px"'))).toEqual({ width: 320, height: 200 });
  });
  it('converts physical units at 96 per inch', () => {
    expect(svgSize(svg('width="2in" height="25.4mm"'))).toEqual({ width: 192, height: 96 });
  });
  it('falls back to the viewBox when sizes are missing or relative', () => {
    expect(svgSize(svg('viewBox="0 0 64 48"'))).toEqual({ width: 64, height: 48 });
    expect(svgSize(svg('width="100%" viewBox="0,0,30,10"'))).toEqual({ width: 30, height: 10 });
  });
  it('keeps the aspect ratio when only one side is given', () => {
    expect(svgSize(svg('width="300" viewBox="0 0 30 10"'))).toEqual({ width: 300, height: 100 });
  });
  it('returns null for documents that are not svg', () => {
    expect(svgSize('<html></html>')).toBeNull();
  });
});
