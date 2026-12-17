// Copies and packs runtime assets that engines fetch into public/ (git-ignored). Runs before dev, build and tests.
// Big wasm files are gzipped and split into ≤ 40 MB parts so any static host accepts them and transfer stays small
// whatever compression the host applies; the browser re-joins and gunzips them (see src/convert/assets.ts).
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const PART = 40 * 1000 * 1000;
const version = (pkg) => JSON.parse(readFileSync(`node_modules/${pkg}/package.json`, 'utf8')).version;

const pdfjs = 'node_modules/pdfjs-dist';
mkdirSync('public/pdfjs', { recursive: true });
cpSync(`${pdfjs}/cmaps`, 'public/pdfjs/cmaps', { recursive: true });
for (const d of ['standard_fonts', 'wasm', 'iccs']) cpSync(`${pdfjs}/${d}`, `public/pdfjs/${d}`, { recursive: true });

/** gzip + split one file; skipped when this version was already packed. */
function pack(src, dir, name) {
  const meta = `${dir}/${name}.json`;
  if (existsSync(meta)) return JSON.parse(readFileSync(meta, 'utf8'));
  const raw = readFileSync(src);
  const gz = gzipSync(raw, { level: 9 });
  const parts = [];
  for (let i = 0; i * PART < gz.length; i++) {
    parts.push(`${name}.gz.${i}`);
    writeFileSync(`${dir}/${name}.gz.${i}`, gz.subarray(i * PART, (i + 1) * PART));
  }
  const info = { parts, bytes: gz.length, raw: raw.length };
  writeFileSync(meta, JSON.stringify(info));
  return info;
}

const manifest = {};
function engine(id, pkg, packed, copied) {
  const base = `/wasm/${id}-${version(pkg)}/`;
  const dir = `public${base}`;
  mkdirSync(dir, { recursive: true });
  for (const [from, to] of copied) cpSync(from.startsWith('scripts/') ? from : `node_modules/${pkg}/${from}`, `${dir}${to}`);
  manifest[id] = { base, files: Object.fromEntries(packed.map(([from, to]) => [to, pack(`node_modules/${pkg}/${from}`, dir, to)])) };
}

engine('office', '@matbee/libreoffice-converter',
  [['wasm/soffice.wasm', 'soffice.wasm'], ['wasm/soffice.data', 'soffice.data']],
  [['wasm/soffice.js', 'soffice.js'], ['wasm/soffice.worker.js', 'soffice.worker.js'], ['dist/browser.worker.global.js', 'browser.worker.global.js'], ['scripts/office-worker.js', 'office-worker.js']]);
engine('pandoc', 'pandoc-wasm', [['src/pandoc.wasm', 'pandoc.wasm']], []);
writeFileSync('public/engines.json', JSON.stringify(manifest, null, 1));
console.log('assets ready:', Object.entries(manifest).map(([k, v]) => `${k} ${(Object.values(v.files).reduce((n, f) => n + f.bytes, 0) / 1e6).toFixed(1)} MB`).join(', '));
