import { findPair } from './pairs';
import { runJob } from './runner';
import { ConvertError } from './errors';
import { rasterizeSvg } from './svg';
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
  let from = pair.from;
  if (from === 'svg') {
    files = await Promise.all(files.map(rasterizeSvg)); // engines then see a PNG
    from = 'png';
  }
  if (!pair.via) return runJob(pair.engine, { kind: 'convert', from, to: pair.to, files, options }, onProgress, signal);

  const first = find(pair.from, pair.via);
  const second = find(pair.via, pair.to);
  if (!first || !second) throw new ConvertError('unsupported');
  const open = options.password ? { password: options.password } : {}; // the input's password opens the first leg
  const mid = await runJob(first.engine, { kind: 'convert', from, to: pair.via, files, options: open }, (v, l) => onProgress(v / 2, l), signal);
  return runJob(
    second.engine,
    { kind: 'convert', from: pair.via, to: pair.to, files: mid.map(({ name, bytes }) => ({ name, bytes })), options },
    (v, l) => onProgress(0.5 + v / 2, l),
    signal,
  );
}
