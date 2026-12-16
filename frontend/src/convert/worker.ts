/// <reference lib="webworker" />
import { toConvertError } from './errors';
import type { EngineModule, FromWorker, ToWorker } from './types';

// Lazy: each engine (and its wasm) is fetched only when its worker first runs a job.
const engines = import.meta.glob<EngineModule>('../engines/*/index.ts');
let engine: Promise<EngineModule> | undefined;

const post = (msg: FromWorker, transfer: Transferable[] = []) => (self as DedicatedWorkerGlobalScope).postMessage(msg, transfer);

self.onmessage = async ({ data: { id, job } }: MessageEvent<ToWorker>) => {
  try {
    const load = engines[`../engines/${self.name}/index.ts`];
    if (!load) throw new Error(`Unknown engine ${self.name}`);
    engine ??= load();
    const mod = await engine.catch((e) => {
      engine = undefined;
      throw Object.assign(new Error(String(e)), { code: 'engine-load-failed' });
    });
    const files = await mod.run(job, (value, label) => post({ id, type: 'progress', value, label }));
    post({ id, type: 'done', files }, files.map((f) => f.bytes));
  } catch (e) {
    const err = toConvertError(e);
    post({ id, type: 'error', code: err.code, message: err.message });
  }
};
