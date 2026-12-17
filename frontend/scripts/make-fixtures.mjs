// Makes tests/fixtures/sample.<format> for every input format the pair matrix needs.
// Existing files are kept (pass --force to remake generated ones). Run: npm run fixtures
//  - images: magick-wasm in Node            - text/markup/data: written here
//  - doc, odt, rtf: macOS textutil          - xls, ods: SheetJS     - epub, odp: zipped by hand
//  - camera RAW + XCF: downloaded, pinned by sha256, not committed (tests/fixtures/.gitignore)
//  - ppt: only LibreOffice writes it, so it comes from the app's own engine: --ppt-from http://localhost:4173
//    (a running `vite build --mode test && vite preview`)
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';
import * as XLSX from 'xlsx';
import { initializeImageMagick, ImageMagick, MagickColor, MagickFormat, MagickGeometry } from '@imagemagick/magick-wasm';

const DIR = new URL('../tests/fixtures/', import.meta.url).pathname;
const force = process.argv.includes('--force');
const out = (name) => join(DIR, name);
const want = (name) => force || !existsSync(out(name));
const put = (name, data) => want(name) && (writeFileSync(out(name), data), console.log('made', name));

// --- images ---
const require = createRequire(import.meta.url);
await initializeImageMagick(readFileSync(require.resolve('@imagemagick/magick-wasm/magick.wasm')));
const IMAGES = { avif: 'Avif', bmp: 'Bmp', dds: 'Dds', exr: 'Exr', gif: 'Gif', hdr: 'Hdr', ico: 'Ico', jp2: 'Jp2', jxl: 'Jxl', pcx: 'Pcx', ppm: 'Ppm', psd: 'Psd', qoi: 'Qoi', tga: 'Tga', tiff: 'Tiff', webp: 'WebP', png: 'Png', jpg: 'Jpeg' };
for (const [ext, fmt] of Object.entries(IMAGES)) {
  if (!want(`sample.${ext}`)) continue;
  ImageMagick.read(new MagickColor('#6B2A63'), 96, 64, (img) => img.write(MagickFormat[fmt], (d) => put(`sample.${ext}`, Buffer.from(d))));
}
// A small PNG for the AI tools' browser tests, so upscaling stays quick: photo.jpg at 64 × 48.
if (want('photo-small.png'))
  ImageMagick.read(readFileSync(out('photo.jpg')), (img) => {
    img.resize(new MagickGeometry(64, 48)); // photo.jpg is 4:3, so no stretching
    img.write(MagickFormat.Png, (d) => put('photo-small.png', Buffer.from(d)));
  });
put('sample.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="64" viewBox="0 0 96 64"><rect width="96" height="64" fill="#3B1238"/><circle cx="48" cy="32" r="20" fill="#F4B23E"/></svg>\n');

// --- text, markup, data ---
const TEXT = {
  txt: 'Quarterly notes\n\nSales rose in the north.\nThe team shipped two releases.\n',
  md: '# Quarterly notes\n\nSales **rose** in the north.\n\n- Two releases\n- One hire\n',
  html: '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><title>Quarterly notes</title></head><body><h1>Quarterly notes</h1><p>Sales <strong>rose</strong> in the north.</p><ul><li>Two releases</li><li>One hire</li></ul><table><tr><th>Region</th><th>Sales</th></tr><tr><td>North</td><td>120</td></tr></table></body></html>\n',
  rst: 'Quarterly notes\n===============\n\nSales **rose** in the north.\n\n- Two releases\n- One hire\n',
  asciidoc: '= Quarterly notes\n\nSales *rose* in the north.\n\n* Two releases\n* One hire\n',
  org: '* Quarterly notes\n\nSales *rose* in the north.\n\n- Two releases\n- One hire\n',
  mediawiki: '== Quarterly notes ==\n\nSales \'\'\'rose\'\'\' in the north.\n\n* Two releases\n* One hire\n',
  textile: 'h1. Quarterly notes\n\nSales *rose* in the north.\n\n* Two releases\n* One hire\n',
  typst: '= Quarterly notes\n\nSales *rose* in the north.\n\n- Two releases\n- One hire\n',
  latex: '\\documentclass{article}\n\\begin{document}\n\\section{Quarterly notes}\nSales \\textbf{rose} in the north.\n\\begin{itemize}\n\\item Two releases\n\\item One hire\n\\end{itemize}\n\\end{document}\n',
  docbook: '<?xml version="1.0" encoding="utf-8"?>\n<article xmlns="http://docbook.org/ns/docbook" version="5.0"><title>Quarterly notes</title><para>Sales <emphasis role="strong">rose</emphasis> in the north.</para><itemizedlist><listitem><para>Two releases</para></listitem><listitem><para>One hire</para></listitem></itemizedlist></article>\n',
  fb2: '<?xml version="1.0" encoding="utf-8"?>\n<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0"><description><title-info><genre>prose</genre><author><first-name>Ada</first-name><last-name>Writer</last-name></author><book-title>Quarterly notes</book-title><lang>en</lang></title-info></description><body><section><title><p>Quarterly notes</p></title><p>Sales rose in the north.</p></section></body></FictionBook>\n',
  opml: '<?xml version="1.0" encoding="utf-8"?>\n<opml version="2.0"><head><title>Quarterly notes</title></head><body><outline text="Sales rose in the north"><outline text="Two releases"/><outline text="One hire"/></outline></body></opml>\n',
  ipynb: JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: {}, cells: [
    { cell_type: 'markdown', id: 'a1', metadata: {}, source: ['# Quarterly notes\n', 'Sales rose in the north.'] },
    { cell_type: 'code', id: 'a2', metadata: {}, execution_count: 1, source: ['print(120 + 80)'], outputs: [{ output_type: 'stream', name: 'stdout', text: ['200\n'] }] },
  ] }, null, 1) + '\n',
  csv: 'region,sales,growth\nNorth,120,0.12\nSouth,80,-0.03\n',
  tsv: 'region\tsales\tgrowth\nNorth\t120\t0.12\nSouth\t80\t-0.03\n',
  json: JSON.stringify([{ region: 'North', sales: 120, growth: 0.12 }, { region: 'South', sales: 80, growth: -0.03 }], null, 2) + '\n',
  ndjson: '{"region":"North","sales":120,"growth":0.12}\n{"region":"South","sales":80,"growth":-0.03}\n',
  yaml: '- region: North\n  sales: 120\n  growth: 0.12\n- region: South\n  sales: 80\n  growth: -0.03\n',
  toml: '[[rows]]\nregion = "North"\nsales = 120\ngrowth = 0.12\n\n[[rows]]\nregion = "South"\nsales = 80\ngrowth = -0.03\n',
  xml: '<?xml version="1.0" encoding="utf-8"?>\n<rows><row><region>North</region><sales>120</sales></row><row><region>South</region><sales>80</sales></row></rows>\n',
};
for (const [ext, text] of Object.entries(TEXT)) put(`sample.${ext}`, text);

// --- word processing via macOS textutil (an independent converter) ---
for (const ext of ['doc', 'odt', 'rtf']) {
  if (!want(`sample.${ext}`)) continue;
  const tmp = mkdtempSync(join(tmpdir(), 'burrow-fx-'));
  writeFileSync(join(tmp, 'in.html'), TEXT.html);
  execFileSync('textutil', ['-convert', ext, '-output', out(`sample.${ext}`), join(tmp, 'in.html')]);
  console.log('made', `sample.${ext}`);
}

// --- spreadsheets via SheetJS ---
const book = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['region', 'sales', 'growth'], ['North', 120, 0.12], ['South', 80, -0.03]]), 'Sales');
for (const [ext, bookType] of [['xls', 'biff8'], ['ods', 'ods']]) put(`sample.${ext}`, XLSX.write(book, { type: 'buffer', bookType }));

// --- zipped by hand: EPUB 3 and ODP (mimetype first and stored, as both specs require) ---
const store = (files) => zipSync({ mimetype: [strToU8(files.mimetype), { level: 0 }], ...Object.fromEntries(Object.entries(files).filter(([k]) => k !== 'mimetype').map(([k, v]) => [k, strToU8(v)])) });
put('sample.epub', store({
  mimetype: 'application/epub+zip',
  'META-INF/container.xml': '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
  'OEBPS/content.opf': '<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:uuid:5b1c8a52-0d2e-4d3f-9b2a-c0c000000001</dc:identifier><dc:title>Quarterly notes</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/></spine></package>',
  'OEBPS/nav.xhtml': '<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="c1.xhtml">Quarterly notes</a></li></ol></nav></body></html>',
  'OEBPS/c1.xhtml': '<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>Quarterly notes</title></head><body><h1>Quarterly notes</h1><p>Sales <strong>rose</strong> in the north.</p></body></html>',
}));
put('sample.odp', store({
  mimetype: 'application/vnd.oasis.opendocument.presentation',
  'META-INF/manifest.xml': '<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.presentation"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>',
  'content.xml': '<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:presentation="urn:oasis:names:tc:opendocument:xmlns:presentation:1.0" office:version="1.2"><office:body><office:presentation><draw:page draw:name="One"><draw:frame svg:x="2cm" svg:y="2cm" svg:width="20cm" svg:height="3cm"><draw:text-box><text:p>Quarterly notes</text:p></draw:text-box></draw:frame></draw:page><draw:page draw:name="Two"><draw:frame svg:x="2cm" svg:y="2cm" svg:width="20cm" svg:height="3cm"><draw:text-box><text:p>Sales rose in the north</text:p></draw:text-box></draw:frame></draw:page></office:presentation></office:body></office:document-content>',
}));

// --- downloaded, CC0 camera RAW from raw.pixls.us; XCF from GIMP's own test files (GPL-3.0-or-later) ---
const PIXLS = 'https://raw.pixls.us/getfile.php/';
const DOWNLOADS = {
  arw: [`${PIXLS}1582/nice/Sony%20-%20ILCE-7S%20-%2014bit%2014bit%20compressed%20%283%3A2%29.ARW`, 'a35ebb2fbec929daa5beb20d1ce5c15a8aac7b1a7a231455387f3df8a7442e07'],
  cr2: [`${PIXLS}2102/nice/Canon%20-%20EOS%2040D%20-%20sRAW2%20%28sRAW%29%20%283%3A2%29.CR2`, 'ba644e7dd2abe74eca260e67f0206ff113bf0f62e710f8130611e964d6be5bf1'],
  cr3: [`${PIXLS}4659/nice/Canon%20-%20EOS%20R6%20-%203%3A2.CR3`, '74abb0a113d075ad9887a058082f40dd2a938c4813a08474d82356f11a027778'],
  dng: [`${PIXLS}7317/nice/Blackmagic%20-%20Micro%20Cinema%20Camera%20-%2012bit%20%2816%3A9%29.dng`, '4c65b8cda205087cfb94d8931811e53e15eb4df538ad67c1b4a3e76c1185b277'],
  nef: [`${PIXLS}5227/nice/Nikon%20-%20D2H%20-%2012bit%2012bit%20compressed%20%28Lossy%20%28type%201%29%29%20%283%3A2%29.NEF`, '155edb938f884ea7372ce98d4ff5f965c3e413b43b95bc9923da6e92082cf914'],
  orf: [`${PIXLS}5424/nice/Olympus%20-%20E-10%20-%2016bit%20%284%3A3%29.ORF`, '2bfdade72439017a60a47aad1e5bbcb1aca36f2be7a21e94a4257a678fb6f4da'],
  pef: [`${PIXLS}2239/nice/Pentax%20-%20K10D%20-%2012bit%2012bit%20compressed%20%283%3A2%29.PEF`, 'e35ae4154a468be3154f5f462e884ba5941f010d3e8f23d347fbec14809f44d3'],
  raf: [`${PIXLS}2726/nice/Fujifilm%20-%20FinePix%20S5000%20-%204%3A3.RAF`, 'dabd5e74521a6980156be9fd4b88d0c37b0fe4d0e0e6f5c12db8cffff1b76297'],
  rw2: [`${PIXLS}7008/nice/Panasonic%20-%20DMC-LX7%20-%201%3A1.RW2`, 'd142a23aca836053ed53e9ce3cb3ed2d434541d734d71a94a6eefadcd08bd31b'],
  srw: [`${PIXLS}3668/nice/Samsung%20-%20NX500%20-%2012bit%2012bit%20normal%20compression%20%283%3A2%29.SRW`, '156e43118811bcecb6fcc600b5f41ee1773c4f00b6a5b2dd72e177e35f6596ab'],
  xcf: ['https://gitlab.gnome.org/GNOME/gimp/-/raw/master/app/tests/files/gimp-2-6-file.xcf', 'a1557a22fd7ba5d8185447c932a708bd2369910203081590e45e3a3cabe46636'],
};
const sha = (b) => createHash('sha256').update(b).digest('hex');
for (const [ext, [url, hash]] of Object.entries(DOWNLOADS)) {
  const name = `sample.${ext}`;
  if (existsSync(out(name)) && sha(readFileSync(out(name))) === hash) continue;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status} from ${url}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (sha(b) !== hash) throw new Error(`${name}: sha256 mismatch (${sha(b)}), refusing to use it`);
  writeFileSync(out(name), b);
  console.log('downloaded', name, `${(b.length / 1e6).toFixed(1)} MB`);
}

// --- ppt from the app's LibreOffice ---
const pptFrom = process.argv[process.argv.indexOf('--ppt-from') + 1];
if (want('sample.ppt') && process.argv.includes('--ppt-from')) {
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch();
  const page = await browser.newPage({ baseURL: pptFrom });
  await page.goto('/');
  await page.waitForFunction(() => !!window.__burrow, null, { timeout: 30_000 });
  const b64 = await page.evaluate(async (src) => {
    const c = window.__burrow;
    const pair = c.PAIRS.find((p) => p.from === 'pptx' && p.to === 'ppt');
    const bytes = Uint8Array.from(atob(src), (ch) => ch.charCodeAt(0)).buffer;
    const [f] = await c.convertPair(pair, [{ name: 'sample.pptx', bytes }], {}, () => {});
    let s = '';
    const u = new Uint8Array(f.bytes);
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
    return btoa(s);
  }, readFileSync(out('sample.pptx')).toString('base64'));
  await browser.close();
  put('sample.ppt', Buffer.from(b64, 'base64'));
} else if (!existsSync(out('sample.ppt'))) console.warn('sample.ppt missing: rerun with --ppt-from http://localhost:4173 against a test-mode preview');
