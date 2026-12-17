// LibreOffice's worker, wrapped. WebKit can't fetch blob URLs as big as LibreOffice's files (~150 MB),
// so the gzipped parts are re-joined here from Cache Storage and handed to Emscripten as bytes
// (Module.wasmBinary / Module.getPreloadedPackage) instead of URLs.
// The page downloads and caches the parts first, with progress; see src/engines/office/index.ts.
'use strict';
importScripts('browser.worker.global.js');
const PARTS = 'cocoon-parts:';
const CACHE = 'cocoon-engines-v1'; // same name as src/convert/assets.ts
const real = self.onmessage;

async function join(spec) {
  const cache = self.caches ? await caches.open(CACHE).catch(() => null) : null;
  const blobs = [];
  for (const u of JSON.parse(spec.slice(PARTS.length))) {
    const r = (cache && (await cache.match(u))) || (await fetch(u));
    if (!r.ok) throw new Error(`Couldn't load ${u}`);
    blobs.push(await r.blob());
  }
  return new Response(new Blob(blobs).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** The wrapped script assigns self.Module just before loading soffice.js: add the bytes to it. */
function inject(wasm, data) {
  let mod;
  Object.defineProperty(self, 'Module', {
    configurable: true,
    get: () => mod,
    set(v) {
      if (v && typeof v === 'object' && !v.wasmBinary) {
        v.wasmBinary = wasm;
        v.getPreloadedPackage = () => data;
      }
      mod = v;
    },
  });
}

// If LibreOffice aborts while starting (e.g. it can't get memory), the library never answers init:
// forward the crash so the app shows an error instead of waiting forever.
let initId = null;
const crash = (why) => initId !== null && (postMessage({ type: 'error', id: initId, error: String(why) }), (initId = null));
self.addEventListener('error', (e) => crash(e.message));
self.addEventListener('unhandledrejection', (e) => crash(e.reason));
const post = self.postMessage.bind(self);
self.postMessage = (msg, ...rest) => {
  if (msg && msg.id === initId && (msg.type === 'ready' || msg.type === 'error')) initId = null;
  return post(msg, ...rest);
};

self.onmessage = async (e) => {
  if (e.data && e.data.type === 'init') initId = e.data.id;
  if (e.data && e.data.type === 'init' && String(e.data.sofficeWasm).startsWith(PARTS)) {
    try {
      inject(await join(e.data.sofficeWasm), await join(e.data.sofficeData));
    } catch (err) {
      return crash(err);
    }
  }
  return real.call(self, e);
};
