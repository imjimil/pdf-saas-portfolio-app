import type { ErrorCode } from './types';

const MESSAGES: Record<ErrorCode, string> = {
  'password-required': 'This file is password-protected. Enter the password to continue.',
  'wrong-password': "That password didn't work. Check it and try again.",
  unsupported: "This file can't be converted this way. Try a different format.",
  corrupt: "This file looks damaged or isn't what its name says. Try exporting it again.",
  'too-large': 'This file is too large to convert on this device.',
  'out-of-memory': 'This device ran out of memory. Try a smaller file, fewer files at once, or a computer.',
  cancelled: 'Conversion cancelled.',
  'engine-load-failed': "The converter couldn't load. Check your connection and try again.",
  unknown: 'Something went wrong while converting. Try again, or try a different format.',
};

export function messageFor(code: ErrorCode): string {
  return MESSAGES[code];
}

export class ConvertError extends Error {
  constructor(
    public code: ErrorCode,
    message?: string,
  ) {
    super(message ?? MESSAGES[code]);
    this.name = 'ConvertError';
  }
}

/** Anything thrown inside an engine → a ConvertError with a code the UI can explain. */
export function toConvertError(e: unknown): ConvertError {
  if (e instanceof ConvertError) return e;
  if (e && typeof e === 'object' && 'code' in e && typeof e.code === 'string' && e.code in MESSAGES)
    return new ConvertError(e.code as ErrorCode, (e as { message?: string }).message);
  // Unexpected errors get the plain message; the engine's own text stays in `cause` for debugging.
  const msg = e instanceof Error ? e.message : String(e);
  const code = e instanceof RangeError || /out of memory|OOM|allocate memory|Array buffer allocation/i.test(msg) ? 'out-of-memory' : 'unknown';
  return Object.assign(new ConvertError(code), { cause: e });
}
