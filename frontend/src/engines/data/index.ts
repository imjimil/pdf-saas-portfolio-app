import { ConvertError } from '../../convert/errors';
import { FORMATS } from '../../formats/formats';
import type { Job, OutputFile, Progress } from '../../convert/types';
import { ONE_TABLE_PER_FILE, readTables, writeTables } from './table';
import { readTree, writeTree } from './tree';
import { TREE } from './pairs';

const base = (name: string) => name.replace(/\.[^.]+$/, '') || 'file';
const toBuffer = (v: Uint8Array | string): ArrayBuffer => {
  const u = typeof v === 'string' ? new TextEncoder().encode(v) : v;
  return u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
};

export async function run(job: Job, progress: Progress): Promise<OutputFile[]> {
  if (job.kind !== 'convert') throw new ConvertError('unsupported');
  const { from, to, options: o } = job;
  const mime = FORMATS[to].mime;
  const out: OutputFile[] = [];

  job.files.forEach((f, i) => {
    const name = base(f.name);
    if (TREE.has(from) && TREE.has(to)) {
      out.push({ name: `${name}.${FORMATS[to].ext[0]}`, mime, bytes: toBuffer(writeTree(to, readTree(from, f.bytes), o.pretty !== false)) });
    } else {
      const tables = readTables(from, f.bytes, o.header !== false);
      const groups = ONE_TABLE_PER_FILE.has(to) && tables.length > 1 ? tables.map((t) => [t]) : [tables];
      for (const g of groups) {
        const suffix = groups.length > 1 ? ` - ${g[0].sheet}` : '';
        out.push({ name: `${name}${suffix}.${FORMATS[to].ext[0]}`, mime, bytes: toBuffer(writeTables(to, g, o as never)) });
      }
    }
    progress((i + 1) / job.files.length);
  });
  return out;
}
