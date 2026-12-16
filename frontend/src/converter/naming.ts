const clean = (s: string) =>
  // eslint-disable-next-line no-control-regex
  s.replace(/[\u0000-\u001f\u007f]/g, '').replace(/[/\\:*?"<>|]/g, '_').trim() || 'file';

/** `scan.png`, then `scan (2).png`, … Adds the result to `taken`. */
export function uniqueName(base: string, ext: string, taken: Set<string>, sanitize = true): string {
  const b = sanitize ? clean(base) : base;
  let name = `${b}.${ext}`;
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${b} (${n}).${ext}`;
  taken.add(name.toLowerCase());
  return name;
}

/** Unique names for a batch. Engines may nest files in folders (`trip_files/a.png`); each segment is cleaned and `..` dropped. */
export function dedupe(names: string[]): string[] {
  const taken = new Set<string>();
  return names.map((n) => {
    const parts = n.split('/').map((p) => p.trim()).filter((p) => p && p !== '.' && p !== '..');
    const leaf = parts.pop() ?? 'file';
    const dir = parts.map(clean).map((p) => `${p}/`).join('');
    const i = leaf.lastIndexOf('.');
    return i > 0 ? uniqueName(dir + clean(leaf.slice(0, i)), leaf.slice(i + 1), taken, false) : uniqueName(dir + clean(leaf), '', taken, false).replace(/\.$/, '');
  });
}

export const baseName = (name: string) => name.replace(/\.[^.]+$/, '');
