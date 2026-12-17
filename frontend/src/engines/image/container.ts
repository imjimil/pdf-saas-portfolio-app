import { unzipSync, zipSync, type Zippable } from 'fflate';
import { ConvertError } from '../../convert/errors';

/** Pictures smaller than this aren't worth recompressing. */
const MIN_BYTES = 20_000;
const MAGIC = { jpg: [0xff, 0xd8, 0xff], png: [0x89, 0x50, 0x4e, 0x47] } as const;

const kindOf = (path: string, data: Uint8Array): 'jpg' | 'png' | undefined => {
  const ext = /\.(jpe?g|png)$/i.exec(path)?.[1].toLowerCase();
  const kind = ext === 'png' ? 'png' : ext ? 'jpg' : undefined;
  return kind && data.length > MIN_BYTES && MAGIC[kind].every((b, i) => data[i] === b) ? kind : undefined;
};

/**
 * Shrinks the pictures inside a zip container (Office, OpenDocument, EPUB) and rebuilds it with the same
 * entries in the same order. Only picture bytes change. When nothing got smaller the input itself comes back,
 * since re-deflating untouched entries could change the file for no gain.
 */
export function recompressContainer(bytes: Uint8Array, shrink: (data: Uint8Array, ext: 'jpg' | 'png') => Uint8Array): Uint8Array {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes);
  } catch {
    throw new ConvertError('corrupt');
  }
  let changed = false;
  const zippable: Zippable = {};
  for (const [path, data] of Object.entries(entries)) {
    const kind = kindOf(path, data);
    const smaller = kind && shrink(data, kind);
    const next = smaller && smaller.length < data.length ? smaller : data;
    changed ||= next !== data;
    // EPUB and OpenDocument readers need `mimetype` first and stored.
    zippable[path] = [next, { level: path === 'mimetype' ? 0 : 9 }];
  }
  return changed ? zipSync(zippable) : bytes;
}
