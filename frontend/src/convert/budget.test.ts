import { describe, it, expect } from 'vitest';
import { outputBudget } from './budget';
import { ConvertError } from './errors';

describe('outputBudget', () => {
  it('stops before outputs outgrow what a phone can hold, saying what to change', () => {
    const add = outputBudget(100, 'images', 'Pick a lower image quality, or fewer pages.');
    add(60);
    let err: unknown;
    try {
      add(50);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(ConvertError);
    expect((err as ConvertError).code).toBe('too-large');
    expect((err as ConvertError).message).toMatch(/images.*lower image quality/);
  });
});
