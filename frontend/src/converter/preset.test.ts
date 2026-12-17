import { describe, it, expect } from 'vitest';
import { presetFor } from './preset';

describe('presetFor', () => {
  it('picks the first listed action that accepts the format', () => {
    expect(presetFor('pdf', { actions: ['merge'] })).toBe('action:merge');
    expect(presetFor('jpg', { actions: ['merge'] })).toBeUndefined(); // a JPG on the merge page stays unpicked
  });
  it('falls back to the target pair', () => {
    expect(presetFor('heic', { target: 'jpg' })).toBe('jpg');
    expect(presetFor('csv', { target: 'jpg' })).toBeUndefined();
  });
});
