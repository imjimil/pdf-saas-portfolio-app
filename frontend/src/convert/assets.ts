import { ConvertError } from './errors';

/** Written by scripts/copy-assets.mjs: big engine files, gzipped and split into parts. */
export interface EngineFile { parts: string[]; bytes: number; raw: number }
export interface EngineAssets { base: string; files: Record<string, EngineFile> }

// Storage names keep the app's old 'cocoon-' prefix so installed copies keep the engines they already downloaded.
const CACHE = 'cocoon-engines-v1'; // also named in scripts/office-worker.js
let manifest: Promise<Record<string, EngineAssets>> | undefined;

const url = (p: string) => new URL(p, globalThis.location.origin).href;

export const engineManifest = () =>
  (manifest ??= fetch(url('/engines.json'), { cache: 'no-cache' })
    .then((r): Promise<Record<string, EngineAssets>> => (r.ok ? r.json() : Promise.reject(new ConvertError('engine-load-failed'))))
    .catch((e) => {
      manifest = undefined;
      throw e instanceof ConvertError ? e : new ConvertError('engine-load-failed');
    }));

async function engine(id: string): Promise<EngineAssets> {
  const m = (await engineManifest())[id];
  if (!m) throw new ConvertError('engine-load-failed');
  return m;
}

const openCache = async () => ('caches' in globalThis ? caches.open(CACHE).catch(() => null) : null);

/** True when every part is already in Cache Storage, so using the engine needs no network. */
export async function isEngineCached(id: string): Promise<boolean> {
  const m = await engine(id);
  const cache = await openCache();
  if (!cache) return false;
  for (const f of Object.values(m.files)) for (const p of f.parts) if (!(await cache.match(url(m.base + p)))) return false;
  return true;
}

export async function engineDownloadMB(id: string): Promise<number> {
  return Math.ceil(Object.values((await engine(id)).files).reduce((n, f) => n + f.bytes, 0) / 1e6);
}

/** One part's bytes, from the cache or the network. Plain buffers, not Blobs: WebKit can't read big cache-backed Blobs ("Too much data buffered"). */
async function part(href: string, cache: Cache | null, onBytes: (n: number) => void): Promise<ArrayBuffer> {
  const hit = await cache?.match(href);
  if (hit) {
    const b = await hit.arrayBuffer();
    onBytes(b.byteLength);
    return b;
  }
  const res = await fetch(href).catch(() => null);
  if (!res?.ok || !res.body) throw new ConvertError('engine-load-failed');
  const chunks: Uint8Array[] = [];
  const reader = res.body.getReader();
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    chunks.push(r.value);
    onBytes(r.value.length);
  }
  const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) (bytes.set(c, at), (at += c.length));
  await cache?.put(href, new Response(bytes)).catch(() => {}); // storage full: still works, just not offline
  return bytes.buffer;
}

/** Fetches (or reads from cache) one engine file's parts, re-joins and gunzips them. */
export async function loadEngineBytes(id: string, file: string, onBytes: (compressedBytes: number) => void): Promise<ArrayBuffer> {
  const m = await engine(id);
  const f = m.files[file];
  if (!f) throw new ConvertError('engine-load-failed');
  const cache = await openCache();
  const parts: ArrayBuffer[] = [];
  for (const p of f.parts) parts.push(await part(url(m.base + p), cache, onBytes));
  // Plain buffers all the way: WebKit can't read a big Blob back ("Too much data buffered"), nor fetch a stream-backed one from another thread.
  const joined = new ReadableStream<BufferSource>({
    async pull(c) {
      const next = parts.shift();
      if (next) c.enqueue(new Uint8Array(next));
      else c.close();
    },
  });
  return new Response(joined.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** The same as a Blob, for callers that want a URL or a typed file. Don't use it for files over ~100 MB. */
export async function loadEngineFile(id: string, file: string, onBytes: (compressedBytes: number) => void): Promise<Blob> {
  const type = file.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream'; // wasm streaming compile needs the type
  return new Blob([await loadEngineBytes(id, file, onBytes)], { type });
}

/** Downloads whatever parts are missing into Cache Storage; returns each file's part URLs. */
export async function cacheEngine(id: string, onBytes: (compressedBytes: number) => void): Promise<Record<string, string[]>> {
  const m = await engine(id);
  const cache = await openCache();
  const out: Record<string, string[]> = {};
  for (const [name, f] of Object.entries(m.files)) {
    out[name] = f.parts.map((p) => url(m.base + p));
    for (const href of out[name]) await part(href, cache, onBytes);
  }
  return out;
}

export const engineUrl = async (id: string, file: string) => url((await engine(id)).base + file);
