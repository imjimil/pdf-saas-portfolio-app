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
  it('returns null for unknown files', async () => {
    expect(await detectFormat(new File([new Uint8Array([1, 2, 3, 4, 5])], 'mystery.bin'))).toBeNull();
  });
});
