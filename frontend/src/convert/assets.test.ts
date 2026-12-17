// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { gzipSync } from 'node:zlib';

const raw = new TextEncoder().encode('engine bytes '.repeat(5000));
const gz = gzipSync(raw);
const half = Math.ceil(gz.length / 2);
const served: Record<string, Uint8Array> = {
  '/engines.json': new TextEncoder().encode(JSON.stringify({ demo: { base: '/wasm/demo-1/', files: { 'x.wasm': { parts: ['x.wasm.gz.0', 'x.wasm.gz.1'], bytes: gz.length, raw: raw.length } } } })),
  '/wasm/demo-1/x.wasm.gz.0': gz.subarray(0, half),
  '/wasm/demo-1/x.wasm.gz.1': gz.subarray(half),
};

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.stubGlobal('location', new URL('http://burrow.test/'));
  vi.stubGlobal('fetch', vi.fn(async (u: string | URL) => {
    const body = served[new URL(String(u)).pathname];
    return body ? new Response(body.slice()) : new Response('missing', { status: 404 });
  }));
});

describe('engine assets', () => {
  it('re-joins and gunzips the parts, reporting compressed bytes', async () => {
    const { loadEngineFile } = await import('./assets');
    let seen = 0;
    const blob = await loadEngineFile('demo', 'x.wasm', (n) => (seen += n));
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(raw);
    expect(seen).toBe(gz.length);
  });

  it('serves the second load from Cache Storage and says so', async () => {
    const store = new Map<string, Response>();
    vi.stubGlobal('caches', {
      open: async () => ({
        match: async (u: string) => store.get(u)?.clone(),
        put: async (u: string, r: Response) => void store.set(u, r),
      }),
    });
    const { loadEngineFile, isEngineCached, engineDownloadMB } = await import('./assets');
    expect(await isEngineCached('demo')).toBe(false);
    expect(await engineDownloadMB('demo')).toBeGreaterThan(0);
    await loadEngineFile('demo', 'x.wasm', () => {});
    expect(await isEngineCached('demo')).toBe(true);
    const calls = vi.mocked(fetch).mock.calls.length;
    await loadEngineFile('demo', 'x.wasm', () => {});
    expect(vi.mocked(fetch).mock.calls.length).toBe(calls); // no network the second time
  });

  it('a missing part fails as engine-load-failed', async () => {
    delete served['/wasm/demo-1/x.wasm.gz.1'];
    const { loadEngineFile } = await import('./assets');
    await expect(loadEngineFile('demo', 'x.wasm', () => {})).rejects.toMatchObject({ code: 'engine-load-failed' });
  });
});
