import { ConvertError } from './errors';

/** Most phones can hold about this much converted output in one tab before the browser kills it. */
export const OUTPUT_BUDGET = 500 * 1024 * 1024;

/** Counts output bytes as they're made; past the limit, stops with a message saying what to change. */
export function outputBudget(limit: number, what: string, advice: string) {
  let total = 0;
  return (bytes: number) => {
    total += bytes;
    if (total > limit)
      throw new ConvertError('too-large', `This makes more ${what} than this device can hold at once (over ${Math.round(limit / 1024 / 1024)} MB). ${advice}`);
  };
}
