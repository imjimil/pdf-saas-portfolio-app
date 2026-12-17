import { describe, it, expect, beforeEach, vi } from 'vitest';
import { runJob, setWorkerFactory, checkSize, IDLE_MS, type WorkerLike } from './runner';
import { ConvertError, toConvertError } from './errors';
import type { Job, OutputFile } from './types';

type FakeRun = (job: Job, progress: (v: number) => void) => Promise<OutputFile[]>;
let created = 0;
let terminated = 0;

/** In-process stand-in for a module worker that speaks the real protocol. */
function fakeFactory(run: FakeRun) {
  return (): WorkerLike => {
    created++;
    const w: WorkerLike = {
      onmessage: null,
      onerror: null,
      terminate: () => void terminated++,
      postMessage: ({ id, job }) => {
        run(job, (value) => w.onmessage?.({ data: { id, type: 'progress', value } } as MessageEvent))
          .then((files) => w.onmessage?.({ data: { id, type: 'done', files } } as MessageEvent))
          .catch((e) => {
            const err = toConvertError(e);
            w.onmessage?.({ data: { id, type: 'error', code: err.code, message: err.message } } as MessageEvent);
          });
      },
    };
    return w;
  };
}

const job: Job = { kind: 'convert', from: 'csv', to: 'json', files: [{ name: 'a.csv', bytes: new ArrayBuffer(3) }], options: {} };
const out = (name: string): OutputFile => ({ name, bytes: new ArrayBuffer(1), mime: 'text/plain' });

beforeEach(() => {
  created = 0;
  terminated = 0;
});

describe('runJob', () => {
  it('reports progress then done', async () => {
    setWorkerFactory(fakeFactory(async (_j, p) => (p(0.5), p(1), [out('a.json')])));
    const seen: number[] = [];
    const files = await runJob('data', job, (v) => seen.push(v));
    expect(seen).toEqual([0.5, 1]);
    expect(files.map((f) => f.name)).toEqual(['a.json']);
  });

  it('cancel mid-run terminates and rejects with cancelled', async () => {
    let started!: () => void;
    const running = new Promise<void>((r) => (started = r));
    setWorkerFactory(fakeFactory(() => (started(), new Promise(() => {}))));
    const ac = new AbortController();
    const p = runJob('image', job, () => {}, ac.signal);
    await running;
    ac.abort();
    await expect(p).rejects.toMatchObject({ code: 'cancelled' });
    expect(terminated).toBe(1);
  });

  it('cancel before start rejects without creating a worker', async () => {
    setWorkerFactory(fakeFactory(async () => [out('x')]));
    const ac = new AbortController();
    const p = runJob('data', job, () => {}, ac.signal);
    ac.abort();
    await expect(p).rejects.toMatchObject({ code: 'cancelled' });
    expect(created).toBe(0);
  });

  it('next job after cancel succeeds on a fresh worker', async () => {
    let hang = true;
    setWorkerFactory(fakeFactory(async () => (hang ? new Promise<never>(() => {}) : [out('ok')])));
    const ac = new AbortController();
    const first = runJob('docs', job, () => {}, ac.signal);
    ac.abort();
    await first.catch(() => {});
    hang = false;
    const before = created;
    expect((await runJob('docs', job, () => {})).map((f) => f.name)).toEqual(['ok']);
    expect(created).toBe(before + 1);
  });

  it('reuses one worker per engine across jobs', async () => {
    setWorkerFactory(fakeFactory(async () => [out('x')]));
    await runJob('pdf', job, () => {});
    await runJob('pdf', job, () => {});
    expect(created).toBe(1);
  });

  it('engine error maps to ConvertError code', async () => {
    setWorkerFactory(fakeFactory(async () => { throw new ConvertError('password-required'); }));
    await expect(runJob('office', job, () => {})).rejects.toMatchObject({ code: 'password-required' });
  });
});

describe('checkSize', () => {
  it('rejects files over pair maxMB', () => {
    const big = { size: 81 * 1024 * 1024 } as File;
    expect(() => checkSize([big], 80)).toThrow(expect.objectContaining({ code: 'too-large' }));
    expect(() => checkSize([{ size: 1024 } as File], 80)).not.toThrow();
  });
});

describe('toConvertError', () => {
  it('maps out-of-memory errors', () => {
    expect(toConvertError(new RangeError('WebAssembly.Memory(): could not allocate memory')).code).toBe('out-of-memory');
    expect(toConvertError(new Error('Aborted(OOM)')).code).toBe('out-of-memory');
    expect(toConvertError('weird').code).toBe('unknown');
  });
});

describe('idle engines', () => {
  it('an engine idle for IDLE_MS is shut down to give its memory back; the next job starts a fresh one', async () => {
    vi.useFakeTimers();
    try {
      setWorkerFactory(fakeFactory(async () => [out('a.json')]));
      await runJob('data', job, () => {});
      await vi.advanceTimersByTimeAsync(IDLE_MS / 2);
      await runJob('data', job, () => {}); // reused within the window, and the timer restarts
      expect([created, terminated]).toEqual([1, 0]);
      await vi.advanceTimersByTimeAsync(IDLE_MS - 1);
      expect(terminated).toBe(0);
      await vi.advanceTimersByTimeAsync(1);
      expect(terminated).toBe(1);
      await runJob('data', job, () => {});
      expect(created).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('engines that fail to start', () => {
  it('are dropped, so a retry starts a fresh one', async () => {
    let calls = 0;
    setWorkerFactory(fakeFactory(async () => {
      if (calls++ === 0) throw new ConvertError('engine-load-failed');
      return [out('a.json')];
    }));
    await expect(runJob('data', job, () => {})).rejects.toMatchObject({ code: 'engine-load-failed' });
    await runJob('data', job, () => {});
    expect([created, terminated]).toEqual([2, 1]);
  });
});
