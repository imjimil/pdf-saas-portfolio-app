// Checks a converter output really is the format it claims: magic bytes for binary formats,
// a real parse for text formats, and the marker file inside zip containers.
import { unzipSync, strFromU8 } from 'fflate';
import { load as loadYaml } from 'js-yaml';
import { parse as parseToml } from 'smol-toml';
import { XMLValidator } from 'fast-xml-parser';

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((x, i) => b[at + i] === x);
const ftyp = (b: Uint8Array, brands: string[]) => startsWith(b, ascii('ftyp'), 4) && brands.some((x) => startsWith(b, ascii(x), 8));

const MAGIC: Record<string, (b: Uint8Array) => boolean> = {
  jpg: (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  png: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  gif: (b) => startsWith(b, ascii('GIF8')),
  webp: (b) => startsWith(b, ascii('RIFF')) && startsWith(b, ascii('WEBP'), 8),
  bmp: (b) => startsWith(b, ascii('BM')),
  tiff: (b) => startsWith(b, [0x49, 0x49, 0x2a, 0]) || startsWith(b, [0x4d, 0x4d, 0, 0x2a]),
  ico: (b) => startsWith(b, [0, 0, 1, 0]),
  avif: (b) => ftyp(b, ['avif', 'avis']),
  heic: (b) => ftyp(b, ['heic', 'heix', 'mif1']),
  jxl: (b) => startsWith(b, [0xff, 0x0a]) || startsWith(b, [0, 0, 0, 0x0c, ...ascii('JXL ')]),
  qoi: (b) => startsWith(b, ascii('qoif')),
  ppm: (b) => b[0] === 0x50 && b[1] >= 0x31 && b[1] <= 0x37,
  pcx: (b) => b[0] === 0x0a,
  tga: (b) => b.length > 18 && [1, 2, 3, 9, 10, 11].includes(b[2]),
  hdr: (b) => startsWith(b, ascii('#?')),
  exr: (b) => startsWith(b, [0x76, 0x2f, 0x31, 0x01]),
  psd: (b) => startsWith(b, ascii('8BPS')),
  jp2: (b) => startsWith(b, [0, 0, 0, 0x0c, ...ascii('jP  ')]) || startsWith(b, [0xff, 0x4f, 0xff, 0x51]),
  dds: (b) => startsWith(b, ascii('DDS ')),
  pdf: (b) => startsWith(b, ascii('%PDF-')),
  doc: (b) => startsWith(b, [0xd0, 0xcf, 0x11, 0xe0]),
  xls: (b) => startsWith(b, [0xd0, 0xcf, 0x11, 0xe0]),
  ppt: (b) => startsWith(b, [0xd0, 0xcf, 0x11, 0xe0]),
};

const ZIP_MARKER: Record<string, string> = {
  docx: 'word/document.xml', xlsx: 'xl/workbook.xml', pptx: 'ppt/presentation.xml',
  odt: 'mimetype', ods: 'mimetype', odp: 'mimetype', epub: 'mimetype',
};

const xml = (t: string, root?: RegExp) => {
  const r = XMLValidator.validate(t);
  if (r !== true) throw new Error(`invalid XML: ${r.err.msg}`);
  if (root && !root.test(t)) throw new Error(`missing ${root}`);
};

const TEXT: Record<string, (t: string) => void> = {
  json: (t) => void JSON.parse(t),
  ipynb: (t) => { if (!Array.isArray(JSON.parse(t).cells)) throw new Error('no cells'); },
  ndjson: (t) => t.split('\n').filter(Boolean).forEach((l) => JSON.parse(l)),
  yaml: (t) => void loadYaml(t),
  toml: (t) => void parseToml(t),
  xml: (t) => xml(t),
  docbook: (t) => xml(t),
  opml: (t) => xml(t, /<opml/),
  fb2: (t) => xml(t, /<FictionBook/),
  svg: (t) => xml(t, /<svg/),
  csv: (t) => { if (!t.split(/\r?\n/)[0].trim()) throw new Error('no header row'); },
  tsv: (t) => { if (!t.split(/\r?\n/)[0].trim()) throw new Error('no header row'); },
  html: (t) => { if (!/<(html|body|p|table|h\d|div)[\s>]/i.test(t)) throw new Error('no HTML elements'); },
  latex: (t) => { if (!/\\[a-zA-Z]+/.test(t)) throw new Error('no LaTeX commands'); },
  sql: (t) => { if (!t.trim().split('\n').every((l) => /^INSERT INTO ".+" \(.+\) VALUES \(.*\);$/.test(l))) throw new Error('not one INSERT statement per line'); },
  rtf: (t) => { if (!t.startsWith('{\\rtf')) throw new Error('not RTF'); },
};
const PLAIN = new Set(['txt', 'md', 'rst', 'asciidoc', 'org', 'mediawiki', 'textile', 'typst']);

export async function validateOutput(formatId: string, bytes: Uint8Array): Promise<void> {
  if (!bytes.length) throw new Error(`${formatId}: empty output`);
  if (MAGIC[formatId]) {
    if (!MAGIC[formatId](bytes)) throw new Error(`${formatId}: wrong magic bytes ${[...bytes.slice(0, 12)].map((x) => x.toString(16).padStart(2, '0')).join(' ')}`);
    return;
  }
  if (ZIP_MARKER[formatId]) {
    const entries = unzipSync(bytes);
    const marker = ZIP_MARKER[formatId];
    if (!entries[marker]) throw new Error(`${formatId}: zip has no ${marker}`);
    if (marker === 'mimetype' && !strFromU8(entries.mimetype).includes(formatId === 'epub' ? 'epub' : 'opendocument')) throw new Error(`${formatId}: wrong mimetype`);
    return;
  }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (!text.trim()) throw new Error(`${formatId}: blank text`);
  if (TEXT[formatId]) {
    try {
      TEXT[formatId](text);
    } catch (e) {
      throw new Error(`${formatId}: ${(e as Error).message}`);
    }
    return;
  }
  if (!PLAIN.has(formatId)) throw new Error(`${formatId}: validateOutput has no check for this format`);
}
