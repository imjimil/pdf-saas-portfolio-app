// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { zipSync, unzipSync, strToU8 } from 'fflate';
import { recompressContainer } from './container';

const jpg = (n: number) => { const b = new Uint8Array(n); b.set([0xff, 0xd8, 0xff]); return b; };
const epub = () => zipSync({ mimetype: [strToU8('application/epub+zip'), { level: 0 }], 'OEBPS/a.xhtml': strToU8('<p>hi</p>'), 'OEBPS/img/big.jpg': jpg(50_000), 'OEBPS/img/small.jpg': jpg(500) });

describe('recompressContainer', () => {
  it('shrinks big images only, keeps order, keeps mimetype first and stored', () => {
    const seen: string[] = [];
    const out = recompressContainer(epub(), (d, ext) => (seen.push(`${ext}:${d.length}`), jpg(1_000)));
    expect(seen).toEqual(['jpg:50000']);
    const entries = unzipSync(out);
    expect(Object.keys(entries)).toEqual(['mimetype', 'OEBPS/a.xhtml', 'OEBPS/img/big.jpg', 'OEBPS/img/small.jpg']);
    expect(entries['OEBPS/img/big.jpg'].length).toBe(1_000);
    expect(new TextDecoder().decode(out.subarray(30, 38))).toBe('mimetype'); // first local header's name
    expect(out[8] | (out[9] << 8)).toBe(0); // compression method 0 = stored
  });
  it('returns the input itself when no picture got smaller', () => {
    const input = epub();
    expect(recompressContainer(input, (d) => d)).toBe(input);
  });
  it('leaves a file whose bytes do not match its extension alone', () => {
    const fake = zipSync({ 'word/media/x.png': jpg(50_000) }); // JPEG bytes named .png
    const seen: number[] = [];
    expect(recompressContainer(fake, (d) => (seen.push(d.length), d.subarray(0, 10)))).toBe(fake);
    expect(seen).toEqual([]);
  });
  it('a file that is not a zip is reported as damaged', () => {
    expect(() => recompressContainer(new Uint8Array([1, 2, 3]), (d) => d)).toThrow(expect.objectContaining({ code: 'corrupt' }));
  });
});
