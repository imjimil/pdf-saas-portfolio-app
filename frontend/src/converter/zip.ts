import { zipSync } from 'fflate';
import type { OutputFile } from '../convert/types';

const STORED = /\.(zip|jpe?g|png|webp|avif|heic|jxl|gif|mp[34]|docx|xlsx|pptx|od[tsp]|epub|pdf|woff2?)$/i;

/** Already-compressed outputs are stored as-is; text gets deflated. */
export function zipAll(files: OutputFile[]): Blob {
  const entries = Object.fromEntries(files.map((f) => [f.name, [new Uint8Array(f.bytes), { level: STORED.test(f.name) ? 0 : 6 }] as const]));
  return new Blob([zipSync(entries as never)], { type: 'application/zip' });
}
