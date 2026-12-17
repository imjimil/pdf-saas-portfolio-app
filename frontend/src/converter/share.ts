import type { OutputFile } from '../convert/types';

export const toFile = (f: OutputFile) => new File([f.bytes], f.name, { type: f.mime });

export function canShare(files: OutputFile[]): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: files.map(toFile) });
}

/** Web Share API with files (phones). Returns false when unsupported so the caller can fall back to download. */
export async function shareFiles(files: OutputFile[]): Promise<boolean> {
  if (!canShare(files)) return false;
  try {
    await navigator.share({ files: files.map(toFile) });
  } catch (e) {
    if ((e as Error).name !== 'AbortError') return false;
  }
  return true;
}
