// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { detectFormat } from './detect';

const fx = (name: string, as = name) =>
  new File([readFileSync(new URL(`../../tests/fixtures/${name}`, import.meta.url))], as);

describe('detectFormat', () => {
  it('detects png renamed to .pdf as png', async () => {
    expect(await detectFormat(fx('sample.png', 'report.pdf'))).toBe('png');
  });
  it('detects heic named .jpg as heic', async () => {
    expect(await detectFormat(fx('sample.heic', 'IMG_0001.jpg'))).toBe('heic');
  });
  it('detects docx by container and extension', async () => {
    expect(await detectFormat(fx('sample.docx'))).toBe('docx');
    expect(await detectFormat(fx('sample.xlsx'))).toBe('xlsx');
    expect(await detectFormat(fx('sample.pptx'))).toBe('pptx');
  });
  it('detects pdf and jpg by magic bytes', async () => {
    expect(await detectFormat(fx('sample.pdf', 'scan'))).toBe('pdf');
    expect(await detectFormat(fx('sample.jpg', 'photo.JPEG'))).toBe('jpg');
  });
  it('detects csv and markdown by extension', async () => {
    expect(await detectFormat(fx('sample.csv'))).toBe('csv');
    expect(await detectFormat(fx('sample.md'))).toBe('md');
  });
  it('sniffs json vs ndjson', async () => {
    expect(await detectFormat(fx('sample.json'))).toBe('json');
    expect(await detectFormat(fx('sample.ndjson', 'events.json'))).toBe('ndjson');
    expect(await detectFormat(fx('sample.json', 'data'))).toBe('json');
  });
  it('binary images without a signature are known by their extension', async () => {
    for (const id of ['dds', 'exr', 'hdr', 'orf', 'pcx', 'qoi']) expect(await detectFormat(fx(`sample.${id}`)), id).toBe(id);
  });
  it('a wrapper signature only trusts an extension that fits inside it', async () => {
    expect(await detectFormat(fx('sample.tiff', 'scan.jpg'))).toBe('tiff');
    const { zipSync } = await import('fflate');
    expect(await detectFormat(new File([zipSync({ 'a.txt': new Uint8Array([104, 105]) })], 'report.pdf'))).toBeNull();
    expect(await detectFormat(fx('sample.dng'))).toBe('dng');
    expect(await detectFormat(fx('sample.svg'))).toBe('svg');
    expect(await detectFormat(fx('sample.docbook'))).toBe('docbook');
  });
  it('every matrix fixture is detected as its own format', async () => {
    const { readdirSync } = await import('node:fs');
    const { FORMATS } = await import('./formats');
    const names = readdirSync(new URL('../../tests/fixtures/', import.meta.url)).filter((n) => /^sample\.\w+$/.test(n) && FORMATS[n.slice(7)]);
    expect(names.length).toBeGreaterThan(50);
    const wrong: string[] = [];
    for (const n of names) {
      const id = n.slice(7);
      const got = await detectFormat(fx(n, `file.${FORMATS[id].ext[0]}`)); // fixtures are named by id; people's files by extension
      if (got !== n.slice(7)) wrong.push(`${n} → ${got}`);
    }
    expect(wrong).toEqual([]);
  });
  it('returns null for unknown files', async () => {
    expect(await detectFormat(new File([new Uint8Array([1, 2, 3, 4, 5])], 'mystery.bin'))).toBeNull();
  });
});
