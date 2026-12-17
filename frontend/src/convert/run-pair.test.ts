import { describe, it, expect } from 'vitest';
import { convertPair } from './run-pair';
import { setWorkerFactory, type WorkerLike } from './runner';
import type { Job, Pair } from './types';

describe('convertPair', () => {
  it('runs a via pair as two legs and maps progress to 0..1', async () => {
    const jobs: Job[] = [];
    setWorkerFactory((): WorkerLike => {
      const w: WorkerLike = {
        onmessage: null, onerror: null, terminate() {},
        postMessage({ id, job }) {
          jobs.push(job);
          const to = job.kind === 'convert' ? job.to : '';
          queueMicrotask(() => {
            w.onmessage?.({ data: { id, type: 'progress', value: 1 } } as MessageEvent);
            w.onmessage?.({ data: { id, type: 'done', files: [{ name: `x.${to}`, bytes: new ArrayBuffer(1), mime: '' }] } } as MessageEvent);
          });
        },
      };
      return w;
    });
    const legs: Record<string, Pair> = {
      'heic-to-png': { from: 'heic', to: 'png', engine: 'image', maxMB: 80 },
      'png-to-pdf': { from: 'png', to: 'pdf', engine: 'pdf', maxMB: 80 },
    };
    const pair: Pair = { from: 'heic', to: 'pdf', engine: 'pdf', via: 'png', maxMB: 80 };
    const seen: number[] = [];
    const out = await convertPair(pair, [{ name: 'a.heic', bytes: new ArrayBuffer(2) }], { pageSize: 'a4', password: 'pw12' }, (v) => seen.push(v), undefined, (f, t) => legs[`${f}-to-${t}`]);
    expect(jobs.map((j) => j.kind === 'convert' && `${j.from}>${j.to}`)).toEqual(['heic>png', 'png>pdf']);
    expect(jobs[0].options).toEqual({ password: 'pw12' }); // the input password opens the first leg
    expect(jobs[1].options).toEqual({ pageSize: 'a4', password: 'pw12' });
    expect(seen).toEqual([0.5, 1]);
    expect(out[0].name).toBe('a.pdf'); // one file in, one out: named after the input, not the middle step
  });
});
