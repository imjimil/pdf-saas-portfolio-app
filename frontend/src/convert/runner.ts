import { ConvertError } from './errors';
import type { EngineId, FromWorker, Job, OutputFile, Progress, ToWorker } from './types';
import { hostInFrame } from './host';

export interface WorkerLike {
  postMessage(msg: ToWorker, transfer?: Transferable[]): void;
  terminate(): void;
  onmessage: ((e: MessageEvent<FromWorker>) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
}

/** LibreOffice runs from a hidden frame with its own CSP (see host.ts and engines/office/frame.ts). */
const IN_FRAME: Partial<Record<EngineId, string>> = { office: '/office-host.html' };

let createWorker = (engine: EngineId): WorkerLike => {
  const src = IN_FRAME[engine];
  return src ? hostInFrame(src) : (new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: engine }) as unknown as WorkerLike);
};

/** Test seam: swap the real module worker for an in-process fake. */
export function setWorkerFactory(f: (engine: EngineId) => WorkerLike) {
  createWorker = f;
  pool.clear();
  for (const t of idle.values()) clearTimeout(t);
  idle.clear();
}

const pool = new Map<EngineId, WorkerLike>();
const queues = new Map<EngineId, Promise<unknown>>();
const idle = new Map<EngineId, ReturnType<typeof setTimeout>>();
let nextId = 1;

/**
 * WebAssembly memory never shrinks, so an engine that has converted one big file keeps that memory until it
 * stops. Idle engines are stopped (and restart from the device cache); on low-memory phones, after every job.
 */
export const IDLE_MS = 60_000;
const lowMemory = () => ((globalThis.navigator as { deviceMemory?: number } | undefined)?.deviceMemory ?? 8) < 4;

function release(engine: EngineId) {
  const w = pool.get(engine);
  pool.delete(engine);
  w?.terminate();
}

/** Runs one job on the engine's worker. Jobs per engine run one at a time (memory). */
export function runJob(engine: EngineId, job: Job, onProgress: Progress, signal?: AbortSignal): Promise<OutputFile[]> {
  clearTimeout(idle.get(engine));
  const prev = queues.get(engine) ?? Promise.resolve();
  const run = prev.catch(() => {}).then(() => execute(engine, job, onProgress, signal));
  queues.set(engine, run);
  const settle = () => {
    if (queues.get(engine) !== run) return; // another job is queued behind this one
    idle.set(engine, setTimeout(() => release(engine), lowMemory() ? 0 : IDLE_MS));
  };
  run.then(settle, settle);
  return run;
}

function execute(engine: EngineId, job: Job, onProgress: Progress, signal?: AbortSignal): Promise<OutputFile[]> {
  if (signal?.aborted) return Promise.reject(new ConvertError('cancelled'));
  let worker = pool.get(engine);
  if (!worker) pool.set(engine, (worker = createWorker(engine)));
  const w = worker;
  const id = nextId++;

  return new Promise<OutputFile[]>((resolve, reject) => {
    const kill = (err: ConvertError) => {
      w.terminate();
      if (pool.get(engine) === w) pool.delete(engine);
      reject(err);
    };
    const onAbort = () => kill(new ConvertError('cancelled'));
    signal?.addEventListener('abort', onAbort, { once: true });
    const done = () => signal?.removeEventListener('abort', onAbort);

    w.onmessage = ({ data }) => {
      if (data.id !== id) return;
      if (data.type === 'progress') return onProgress(data.value, data.label);
      done();
      if (data.type === 'done') resolve(data.files);
      // An engine that couldn't start may be half-started: drop it so a retry begins clean.
      else if (data.code === 'engine-load-failed') kill(new ConvertError(data.code, data.message));
      else reject(new ConvertError(data.code, data.message));
    };
    // A crashed worker (often OOM on phones) can't be reused.
    w.onerror = () => (done(), kill(new ConvertError('engine-load-failed')));
    w.postMessage({ id, job }, job.files.map((f) => f.bytes));
  });
}

export function checkSize(files: Pick<File, 'size'>[], maxMB: number): void {
  if (files.some((f) => f.size > maxMB * 1024 * 1024))
    throw new ConvertError('too-large', `This file is too large to convert on this device. The limit for this conversion is ${maxMB} MB.`);
}
