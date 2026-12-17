// Downloads the AI models into models/ (git-ignored), checking size and sha256, so builds are reproducible.
// copy-assets.mjs then packs them for serving from our own origin; nothing is ever fetched from these hosts at runtime.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, statSync, unlinkSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const MODELS = [
  {
    file: 'isnet-general-use.onnx',
    url: 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx',
    bytes: 178_648_008,
    sha256: '60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a',
  },
  {
    file: 'realesrgan_general_x4v3.onnx',
    url: 'https://huggingface.co/EasyImageSharp/EasyImageSharp-models/resolve/main/realesrgan_general_x4v3.onnx',
    bytes: 4_867_416,
    sha256: 'aaa2b465d2258bdcc30d51076bc358da00d1595d2fa05697979e782f97de325a',
  },
];

const sha256 = async (path) => {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
};

mkdirSync('models', { recursive: true });
for (const { file, url, bytes, sha256: want } of MODELS) {
  const path = `models/${file}`;
  if (existsSync(path) && statSync(path).size === bytes && (await sha256(path)) === want) continue;

  console.log(`downloading ${file} (${(bytes / 1e6).toFixed(1)} MB)`);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok || !res.body) {
    console.error(`${file}: download failed (HTTP ${res.status})`);
    process.exit(1);
  }
  const part = `${path}.part`;
  await pipeline(Readable.fromWeb(res.body), createWriteStream(part));
  const got = await sha256(part);
  if (got !== want || statSync(part).size !== bytes) {
    unlinkSync(part);
    console.error(`${file}: sha256 mismatch (got ${got})`);
    process.exit(1);
  }
  renameSync(part, path);
}
console.log('models ready');
