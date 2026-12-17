import { FORMATS } from './formats.ts';

/** Formats Burrow only writes; registering as a handler for them would offer files it can't open. */
export const OUTPUT_ONLY = new Set(['sql']);

/** The web manifest's `file_handlers[].accept`: MIME type → dotted extensions, for every format Burrow opens. */
export function fileHandlerAccept(): Record<string, string[]> {
  const accept: Record<string, string[]> = {};
  for (const f of Object.values(FORMATS)) {
    if (OUTPUT_ONLY.has(f.id)) continue;
    (accept[f.mime] ??= []).push(...f.ext.map((e) => `.${e}`));
  }
  return accept;
}
