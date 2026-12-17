export type EngineId = 'pdf' | 'image' | 'data' | 'docs' | 'office' | 'ai';

export interface OptionField {
  key: string;
  label: string;
  type: 'select' | 'range' | 'toggle' | 'text' | 'password' | 'pages';
  default: string | number | boolean;
  choices?: { value: string; label: string }[];
  min?: number;
  max?: number;
  step?: number;
  help?: string;
}

export interface Pair {
  from: string;
  to: string;
  engine: EngineId;
  options?: OptionField[];
  /** Shown before converting when something is lost or simplified. */
  note?: string;
  popular?: boolean;
  maxMB: number;
  /** Convert from → via (its own pair) then via → to. */
  via?: string;
  /** All files go to the engine in one job (e.g. many photos → one PDF). */
  batch?: boolean;
}

export interface Action {
  id: string;
  label: string;
  summary: string;
  engine: EngineId;
  /** Format ids this action works on. */
  accepts: string[];
  /** Which tools page lists it. Actions without one are reached another way (e.g. the Compress page). */
  page?: 'pdf' | 'image';
  /** Output format per input format, when it differs from the input (e.g. { heic: 'jpg' }). */
  output?: Partial<Record<string, string>>;
  /** A key of PANELS (src/converter/panels.tsx): an interactive panel shown under the target picker. */
  panel?: string;
  /** Big files (ids from engines.json) to fetch once before this action runs; `purpose` ends the sentence "…download to {purpose}". */
  downloads?: { ids: string[]; purpose: string };
  /** The run button's words, e.g. "Sign PDF"; defaults to `label`. */
  cta?: string;
  /** Results show "before → after (−NN%)" for each file. */
  showSaving?: boolean;
  multiple?: boolean;
  /** Works on exactly one file at a time. */
  single?: boolean;
  options?: OptionField[];
  maxMB: number;
}

export interface InputFile {
  name: string;
  bytes: ArrayBuffer;
}

export interface OutputFile {
  name: string;
  bytes: ArrayBuffer;
  mime: string;
  /** One plain sentence about this result, shown beside its size (e.g. what was removed). */
  note?: string;
  /** Size of the file this came from, for tools that show a saving. */
  sourceBytes?: number;
}

export type Options = Record<string, unknown>;

export type Job =
  | { kind: 'convert'; from: string; to: string; files: InputFile[]; options: Options }
  | { kind: 'action'; action: string; from: string; files: InputFile[]; options: Options };

export type ErrorCode =
  | 'password-required'
  | 'wrong-password'
  | 'unsupported'
  | 'corrupt'
  | 'too-large'
  | 'out-of-memory'
  | 'cancelled'
  | 'engine-load-failed'
  | 'unknown';

export type ToWorker = { id: number; job: Job };
export type FromWorker =
  | { id: number; type: 'progress'; value: number; label?: string }
  | { id: number; type: 'done'; files: OutputFile[] }
  | { id: number; type: 'error'; code: ErrorCode; message: string };

export type Progress = (value: number, label?: string) => void;

/** What every `src/engines/<id>/index.ts` exports. */
export interface EngineModule {
  run(job: Job, progress: Progress): Promise<OutputFile[]>;
}
