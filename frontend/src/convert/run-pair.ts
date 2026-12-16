import { findPair } from './pairs';
import { runJob } from './runner';
import { ConvertError } from './errors';
import type { InputFile, Options, OutputFile, Pair, Progress } from './types';

/** Runs a pair; a `via` pair runs as two legs (options apply to the final leg). */
export async function convertPair(
  pair: Pair,
  files: InputFile[],
  options: Options,
  onProgress: Progress,
  signal?: AbortSignal,
  find = findPair,
): Promise<OutputFile[]> {
  if (!pair.via) return runJob(pair.engine, { kind: 'convert', from: pair.from, to: pair.to, files, options }, onProgress, signal);

  const first = find(pair.from, pair.via);
  const second = find(pair.via, pair.to);
  if (!first || !second) throw new ConvertError('unsupported');
  const mid = await runJob(first.engine, { kind: 'convert', from: pair.from, to: pair.via, files, options: {} }, (v, l) => onProgress(v / 2, l), signal);
  return runJob(
    second.engine,
    { kind: 'convert', from: pair.via, to: pair.to, files: mid.map(({ name, bytes }) => ({ name, bytes })), options },
    (v, l) => onProgress(0.5 + v / 2, l),
    signal,
  );
}
