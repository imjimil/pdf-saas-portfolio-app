import type { ErrorCode, Options, OutputFile } from '../convert/types';

export type Stage = 'empty' | 'ready' | 'running' | 'done';

export interface Group {
  /** Format id, or 'unknown' for files we can't read. */
  from: string;
  files: File[];
  /** Target format id, or `action:<id>` for PDF actions. */
  target?: string;
  options: Options;
}

export interface State {
  stage: Stage;
  groups: Group[];
  progress: Record<string, number>;
  label?: string;
  results: OutputFile[];
  error?: { code: ErrorCode; message: string; from: string };
}

export type Event =
  | { type: 'add'; files: { file: File; format: string | null }[] }
  | { type: 'remove'; from: string; index: number }
  | { type: 'move'; from: string; index: number; by: -1 | 1 }
  | { type: 'setTarget'; from: string; target: string }
  | { type: 'setOption'; from: string; key: string; value: unknown }
  | { type: 'start' }
  | { type: 'progress'; key: string; value: number; label?: string }
  | { type: 'finish'; results: OutputFile[] }
  | { type: 'fail'; code: ErrorCode; message: string; from: string }
  | { type: 'reset' };

export const initialState: State = { stage: 'empty', groups: [], progress: {}, results: [] };

const mapGroup = (s: State, from: string, fn: (g: Group) => Group): Group[] => s.groups.map((g) => (g.from === from ? fn(g) : g));

/** Events that change what's being converted: ignored mid-run, so a drop or paste can't start a second run. */
const EDITS = new Set<Event['type']>(['add', 'remove', 'move', 'setTarget', 'setOption', 'start']);

export function reducer(state: State, e: Event): State {
  if (state.stage === 'running' && EDITS.has(e.type)) return state;
  switch (e.type) {
    case 'add': {
      const base = state.stage === 'done' ? initialState : state;
      const groups = base.groups.map((g) => ({ ...g, files: [...g.files] }));
      for (const { file, format } of e.files) {
        const from = format ?? 'unknown';
        const g = groups.find((x) => x.from === from);
        if (g) g.files.push(file);
        else groups.push({ from, files: [file], options: {} });
      }
      return { ...base, stage: groups.length ? 'ready' : base.stage, groups, error: undefined };
    }
    case 'remove': {
      const groups = mapGroup(state, e.from, (g) => ({ ...g, files: g.files.filter((_, i) => i !== e.index) })).filter((g) => g.files.length);
      return groups.length ? { ...state, groups, error: undefined } : initialState;
    }
    case 'move':
      return {
        ...state,
        groups: mapGroup(state, e.from, (g) => {
          const to = e.index + e.by;
          if (to < 0 || to >= g.files.length) return g;
          const files = [...g.files];
          [files[e.index], files[to]] = [files[to], files[e.index]];
          return { ...g, files };
        }),
      };
    case 'setTarget':
      return { ...state, groups: mapGroup(state, e.from, (g) => ({ ...g, target: e.target, options: {} })), error: undefined };
    case 'setOption':
      return { ...state, groups: mapGroup(state, e.from, (g) => ({ ...g, options: { ...g.options, [e.key]: e.value } })) };
    case 'start':
      return { ...state, stage: 'running', progress: {}, label: undefined, results: [], error: undefined };
    case 'progress':
      return { ...state, progress: { ...state.progress, [e.key]: e.value }, label: e.label ?? state.label };
    case 'finish':
      return { ...state, stage: 'done', results: e.results };
    case 'fail':
      return { ...state, stage: 'ready', error: { code: e.code, message: e.message, from: e.from } };
    case 'reset':
      return initialState;
  }
}
