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
/** `version` names the folder (a package version, or a model revision); `root` is what the `from` paths are under. */
function engine(id, version, root, packed, copied) {
  const base = `/wasm/${id}-${version}/`;
  const dir = `public${base}`;
  mkdirSync(dir, { recursive: true });
  for (const [from, to] of copied) cpSync(from.startsWith('scripts/') ? from : `${root}/${from}`, `${dir}${to}`);
  manifest[id] = { base, files: Object.fromEntries(packed.map(([from, to]) => [to, pack(`${root}/${from}`, dir, to)])) };
}

engine('office', version('@matbee/libreoffice-converter'), 'node_modules/@matbee/libreoffice-converter',
  [['wasm/soffice.wasm', 'soffice.wasm'], ['wasm/soffice.data', 'soffice.data']],
  [['wasm/soffice.js', 'soffice.js'], ['wasm/soffice.worker.js', 'soffice.worker.js'], ['dist/browser.worker.global.js', 'browser.worker.global.js'], ['scripts/office-worker.js', 'office-worker.js']]);
engine('pandoc', version('pandoc-wasm'), 'node_modules/pandoc-wasm', [['src/pandoc.wasm', 'pandoc.wasm']], []);
// The AI runtime, and the two models from scripts/fetch-models.mjs. The model number is a revision: bump it if a model changes, so caches refresh.
engine('ai-runtime', version('onnxruntime-web'), 'node_modules/onnxruntime-web', [['dist/ort-wasm-simd-threaded.asyncify.wasm', 'ort.wasm']], []);
engine('ai-cutout', '1', 'models', [['isnet-general-use.onnx', 'model.onnx']], []);
engine('ai-upscale', '1', 'models', [['realesrgan_general_x4v3.onnx', 'model.onnx']], []);
writeFileSync('public/engines.json', JSON.stringify(manifest, null, 1));
console.log('assets ready:', Object.entries(manifest).map(([k, v]) => `${k} ${(Object.values(v.files).reduce((n, f) => n + f.bytes, 0) / 1e6).toFixed(1)} MB`).join(', '));
