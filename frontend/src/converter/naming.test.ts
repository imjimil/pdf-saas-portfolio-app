import { describe, it, expect } from 'vitest';
import { uniqueName, dedupe } from './naming';

describe('naming', () => {
  it('duplicate names get (2), (3)', () => {
    const taken = new Set<string>();
    expect(uniqueName('scan', 'png', taken)).toBe('scan.png');
    expect(uniqueName('scan', 'png', taken)).toBe('scan (2).png');
    expect(uniqueName('scan', 'png', taken)).toBe('scan (3).png');
    expect(dedupe(['a.jpg', 'a.jpg', 'b.jpg'])).toEqual(['a.jpg', 'a (2).jpg', 'b.jpg']);
  });
  it('keeps unicode names', () => {
    expect(uniqueName('Zoë – 履歴書', 'pdf', new Set())).toBe('Zoë – 履歴書.pdf');
  });
  it('strips path separators and control characters', () => {
    expect(uniqueName('../etc/pa\u0000ss', 'txt', new Set())).toBe('.._etc_pass.txt');
    expect(uniqueName('', 'txt', new Set())).toBe('file.txt');
  });

  it('keeps engine folders but never lets a path climb out of the zip', () => {
    expect(dedupe(['trip.md', 'trip_files/media/a.png'])).toEqual(['trip.md', 'trip_files/media/a.png']);
    expect(dedupe(['../../etc/x.png', '/abs/y.png', 'a\\b.png', 'dir//z.png'])).toEqual(['etc/x.png', 'abs/y.png', 'a_b.png', 'dir/z.png']);
    expect(dedupe(['f/a.png', 'f/a.png'])).toEqual(['f/a.png', 'f/a (2).png']);
  });
});
