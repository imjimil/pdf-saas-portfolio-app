import { describe, it, expect } from 'vitest';
import { OUTPUT_ONLY, fileHandlerAccept } from './openable';
import { FORMATS } from './formats';
import { actionsFor, targetsFor } from '../convert/pairs';

describe('file handlers', () => {
  it('offer exactly the formats Burrow can open', () => {
    for (const id of Object.keys(FORMATS)) {
      const opens = targetsFor(id).length + actionsFor(id).length > 0;
      expect(opens, id).toBe(!OUTPUT_ONLY.has(id));
    }
  });
  it('map MIME types to dotted extensions', () => {
    const a = fileHandlerAccept();
    expect(a['application/pdf']).toEqual(['.pdf']);
    expect(a['image/jpeg']).toEqual(['.jpg', '.jpeg', '.jpe', '.jfif']);
    expect(a['application/sql']).toBeUndefined();
  });
});
