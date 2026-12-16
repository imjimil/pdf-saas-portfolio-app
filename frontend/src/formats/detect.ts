import { fileTypeFromBlob } from 'file-type';
import { FORMATS, formatByExt } from './formats';

/** file-type ids that only say "some format inside a wrapper"; the extension picks which one. */
const WRAPPERS = new Set(['zip', 'cfb', 'tif', 'xml']);
const ALIASES: Record<string, string> = { tif: 'tiff', heif: 'heic', jpeg: 'jpg', pnm: 'ppm', pgm: 'ppm', pbm: 'ppm', j2c: 'jp2', jpx: 'jp2' };

const extOf = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');

/** Magic bytes first, extension second, then a small text sniff. Returns a format id or null. */
export async function detectFormat(file: File): Promise<string | null> {
  const byExt = formatByExt(extOf(file.name));
  const magic = await fileTypeFromBlob(file).catch(() => undefined);

  if (magic) {
    if (WRAPPERS.has(magic.ext) && byExt) return byExt.id;
    const id = ALIASES[magic.ext] ?? magic.ext;
    if (FORMATS[id]) return id;
    if (byExt) return byExt.id;
    return magic.ext === 'xml' ? 'xml' : null;
  }

  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  if (head.includes(0)) return null; // binary we don't know
  const text = new TextDecoder().decode(head).replace(/^\uFEFF/, '').trimStart();

  if ((!byExt || byExt.id === 'json' || byExt.id === 'ndjson') && /^[[{]/.test(text)) return sniffJson(text);
  if (byExt) return byExt.id;
  if (/^<svg[\s>]/i.test(text) || /^<\?xml[^>]*>\s*<svg[\s>]/i.test(text)) return 'svg';
  if (/^<!doctype html|^<html[\s>]/i.test(text)) return 'html';
  if (/^<\?xml/.test(text)) return 'xml';
  return null;
}

function sniffJson(text: string): string {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return 'json';
  try {
    JSON.parse(lines[0]);
    return /^\s*[[{]/.test(lines[1]) ? 'ndjson' : 'json';
  } catch {
    return 'json'; // first line isn't complete JSON → a pretty-printed document
  }
}
