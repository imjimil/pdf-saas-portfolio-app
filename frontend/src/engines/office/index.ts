import { WorkerBrowserConverter } from '@matbee/libreoffice-converter/browser';
import { cacheEngine, engineManifest, engineUrl } from '../../convert/assets';
import { ConvertError } from '../../convert/errors';
import type { Job, OutputFile, Progress } from '../../convert/types';
import { FORMATS } from '../../formats/formats';

// Runs inside office-host.html (see frame.ts); WorkerBrowserConverter does the heavy work in its own worker.
let ready: Promise<WorkerBrowserConverter> | undefined;




/** Downloads (or reads from cache) LibreOffice once per worker, then boots it in its own child worker. */
export const START_TIMEOUT_MS = 90_000;

function converter(progress: Progress) {
  return (ready ??= (async () => {
    const m = (await engineManifest()).office;
    const total = Object.values(m.files).reduce((n, f) => n + f.bytes, 0);
    let got = 0;
    const onBytes = (n: number) => {
      got += n;
      progress(0.8 * (got / total), `Getting the Office engine · ${Math.round(got / 1e6)} of ${Math.round(total / 1e6)} MB`);
    };
    const parts = await cacheEngine('office', onBytes);
    progress(0.85, 'Starting the Office engine');
    // office-worker.js re-joins these and hands LibreOffice the bytes: WebKit can't fetch blob URLs this big.
    const c = new WorkerBrowserConverter({
      sofficeJs: await engineUrl('office', 'soffice.js'),
      sofficeWorkerJs: await engineUrl('office', 'soffice.worker.js'),
      browserWorkerJs: await engineUrl('office', 'office-worker.js'),
      sofficeWasm: `cocoon-parts:${JSON.stringify(parts['soffice.wasm'])}`,
      sofficeData: `cocoon-parts:${JSON.stringify(parts['soffice.data'])}`,
    });
    // If LibreOffice never finishes starting (seen when several start at once on one machine), say so instead of
    // showing "Starting" forever; the runner then drops the frame and a retry starts clean.
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      c.initialize(),
      new Promise((_, reject) => (timer = setTimeout(() => reject(new ConvertError('engine-load-failed')), START_TIMEOUT_MS))),
    ]).finally(() => clearTimeout(timer));
    return c;
  })().catch((e) => {
    ready = undefined;
    throw e instanceof ConvertError ? e : new ConvertError('engine-load-failed');
  }));
}

function mapError(e: unknown, name: string, from: string, password?: string): ConvertError {
  const code = (e as { code?: string })?.code;
  if (code === 'PASSWORD_REQUIRED') return new ConvertError(password ? 'wrong-password' : 'password-required');
  if (code === 'UNSUPPORTED_FORMAT') return new ConvertError('unsupported');
  if (code === 'WASM_NOT_INITIALIZED') {
    ready = undefined;
    return new ConvertError('engine-load-failed');
  }
  if (/memory|alloc/i.test(String((e as Error)?.message))) return new ConvertError('out-of-memory');
  return new ConvertError('corrupt', `${name} couldn't be opened as ${FORMATS[from]?.label ?? from}. It may be damaged, or saved by an app Cocoon can't read yet.`);
}

export async function run(job: Job, progress: Progress): Promise<OutputFile[]> {
  if (job.kind !== 'convert') throw new ConvertError('unsupported');
  const c = await converter(progress);
  const { from, to, files, options } = job;
  const password = (options.password as string) || undefined;
  const out: OutputFile[] = [];
  for (const [i, f] of files.entries()) {
    let r;
    try {
      r = await c.convert(new Uint8Array(f.bytes), { outputFormat: to as never, inputFormat: from as never, password }, f.name);
    } catch (e) {
      throw mapError(e, f.name, from, password);
    }
    const bytes = r.data.buffer.slice(r.data.byteOffset, r.data.byteOffset + r.data.byteLength) as ArrayBuffer;
    out.push({ name: `${f.name.replace(/\.[^.]+$/, '') || 'document'}.${FORMATS[to]?.ext[0] ?? to}`, mime: FORMATS[to]?.mime ?? r.mimeType, bytes });
    progress(0.9 + 0.1 * ((i + 1) / files.length));
  }
  return out;
}
