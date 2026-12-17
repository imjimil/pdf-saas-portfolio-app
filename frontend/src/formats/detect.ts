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
    const id = ALIASES[magic.ext] ?? magic.ext;
    if (WRAPPERS.has(magic.ext)) {
      // XML is text, so its extension decides; a binary wrapper only trusts an extension that lives inside it.
      if (byExt && (magic.ext === 'xml' || byExt.container === magic.ext || byExt.id === id)) return byExt.id;
      return FORMATS[id] ? id : null; // a TIFF named .jpg is a TIFF; a zip named .pdf is unknown
    }
    if (FORMATS[id]) return id;
    return byExt?.id ?? null;
  }

  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  // Some image formats (DDS, EXR, HDR, PCX, QOI, ORF) have no signature file-type knows: trust their extension.
  if (head.includes(0)) return byExt && (byExt.family === 'image' || byExt.family === 'raw') ? byExt.id : null;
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
