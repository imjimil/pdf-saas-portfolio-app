import { describe, it, expect } from 'vitest';
import { ConvertError, toConvertError } from './errors';

describe('toConvertError', () => {
  it('shows people the plain message, not an engine’s internal error text', () => {
    const stack = toConvertError(new RangeError('Maximum call stack size exceeded.'));
    expect(stack.code).toBe('out-of-memory');
    expect(stack.message).toMatch(/ran out of memory/);
    const odd = toConvertError(new TypeError("Cannot read properties of undefined (reading 'x')"));
    expect(odd.code).toBe('unknown');
    expect(odd.message).toMatch(/Something went wrong/);
  });
  it('keeps specific messages engines chose to show', () => {
    expect(toConvertError(new ConvertError('corrupt', 'This CSV has an unclosed quote on row 3.')).message).toBe('This CSV has an unclosed quote on row 3.');
  });
});
