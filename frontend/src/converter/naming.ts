const clean = (s: string) =>
  // eslint-disable-next-line no-control-regex
  s.replace(/[\u0000-\u001f\u007f]/g, '').replace(/[/\\:*?"<>|]/g, '_').trim() || 'file';

/** `scan.png`, then `scan (2).png`, … Adds the result to `taken`. */
export function uniqueName(base: string, ext: string, taken: Set<string>): string {
  const b = clean(base);
  let name = `${b}.${ext}`;
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${b} (${n}).${ext}`;
  taken.add(name.toLowerCase());
  return name;
}

export function dedupe(names: string[]): string[] {
  const taken = new Set<string>();
  return names.map((n) => {
    const i = n.lastIndexOf('.');
    return i > 0 ? uniqueName(n.slice(0, i), n.slice(i + 1), taken) : uniqueName(n, '', taken).replace(/\.$/, '');
  });
}

export const baseName = (name: string) => name.replace(/\.[^.]+$/, '');
