import { describe, it, expect } from 'vitest';
import { reducer, initialState, type State, type Event } from './state';

const f = (name: string) => new File(['x'], name);
const add = (s: State, ...items: [string, string | null][]) => reducer(s, { type: 'add', files: items.map(([n, format]) => ({ file: f(n), format })) });

describe('converter state', () => {
  it('mixed batch groups by format', () => {
    const s = add(initialState, ['a.pdf', 'pdf'], ['b.jpg', 'jpg'], ['c.pdf', 'pdf'], ['d.jpg', 'jpg'], ['e.jpg', 'jpg']);
    expect(s.stage).toBe('ready');
    expect(s.groups.map((g) => [g.from, g.files.map((x) => x.name)])).toEqual([
      ['pdf', ['a.pdf', 'c.pdf']],
      ['jpg', ['b.jpg', 'd.jpg', 'e.jpg']],
    ]);
  });

  it('targets per group are independent', () => {
    let s = add(initialState, ['a.pdf', 'pdf'], ['b.jpg', 'jpg']);
    s = reducer(s, { type: 'setTarget', from: 'jpg', target: 'png' });
    s = reducer(s, { type: 'setOption', from: 'jpg', key: 'quality', value: 70 });
    expect(s.groups.find((g) => g.from === 'pdf')!.target).toBeUndefined();
    expect(s.groups.find((g) => g.from === 'jpg')).toMatchObject({ target: 'png', options: { quality: 70 } });
    s = reducer(s, { type: 'setTarget', from: 'jpg', target: 'webp' });
    expect(s.groups.find((g) => g.from === 'jpg')!.options).toEqual({});
  });

  it('unknown files land in unknown group', () => {
    const s = add(initialState, ['x.bin', null], ['y.csv', 'csv']);
    expect(s.groups.map((g) => g.from)).toEqual(['unknown', 'csv']);
  });

  it('remove drops a file and an emptied group', () => {
    let s = add(initialState, ['a.csv', 'csv'], ['b.json', 'json']);
    s = reducer(s, { type: 'remove', from: 'json', index: 0 });
    expect(s.groups.map((g) => g.from)).toEqual(['csv']);
    s = reducer(s, { type: 'remove', from: 'csv', index: 0 });
    expect(s.stage).toBe('empty');
  });

  it('fail keeps files so user can retry', () => {
    let s = add(initialState, ['a.pdf', 'pdf']);
    s = reducer(s, { type: 'setTarget', from: 'pdf', target: 'jpg' });
    s = reducer(s, { type: 'start' });
    expect(s.stage).toBe('running');
    s = reducer(s, { type: 'fail', code: 'password-required', message: 'm', from: 'pdf' });
    expect(s.stage).toBe('ready');
    expect(s.groups[0].files).toHaveLength(1);
    expect(s.error).toMatchObject({ code: 'password-required', from: 'pdf' });
  });

  it('adding files after done starts a fresh batch', () => {
    let s = add(initialState, ['a.csv', 'csv']);
    s = reducer(s, { type: 'finish', results: [{ name: 'a.json', bytes: new ArrayBuffer(1), mime: '' }] });
    s = add(s, ['b.png', 'png']);
    expect(s.results).toEqual([]);
    expect(s.groups.map((g) => g.from)).toEqual(['png']);
  });

  it('reset returns to empty with no groups or results', () => {
    let s = add(initialState, ['a.csv', 'csv']);
    s = reducer(s, { type: 'finish', results: [{ name: 'a.json', bytes: new ArrayBuffer(1), mime: '' }] });
    s = reducer(s, { type: 'reset' });
    expect(s).toEqual(initialState);
  });
});

describe('while converting', () => {
  it('ignores changes to the batch until the run ends (drop, paste, picker, options, a second start)', () => {
    const f = (name: string) => new File(['x'], name);
    let s = reducer(initialState, { type: 'add', files: [{ file: f('a.csv'), format: 'csv' }] });
    s = reducer(s, { type: 'setTarget', from: 'csv', target: 'json' });
    s = reducer(s, { type: 'start' });
    const running = s;
    for (const e of [
      { type: 'add', files: [{ file: f('b.png'), format: 'png' }] },
      { type: 'remove', from: 'csv', index: 0 },
      { type: 'move', from: 'csv', index: 0, by: 1 },
      { type: 'setTarget', from: 'csv', target: 'xlsx' },
      { type: 'setOption', from: 'csv', key: 'pretty', value: false },
      { type: 'start' },
    ] as Event[]) expect(reducer(running, e), e.type).toBe(running);
    expect(reducer(running, { type: 'finish', results: [] }).stage).toBe('done');
  });
});
