// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// Tokens live only in app.css; this test reads them from there so the check can't drift.
const css = readFileSync(new URL('../styles/app.css', import.meta.url), 'utf8');
const block = (re: RegExp) => Object.fromEntries([...(css.match(re)?.[1] ?? '').matchAll(/--color-([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
const light = block(/@theme\s*{([^}]*)}/);
const dark = { ...light, ...block(/\.dark\s*{([^}]*)}/) };

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const PAIRS: [fg: string, bg: string][] = [
  ['mulberry', 'silk'], ['mulberry-600', 'silk'], ['ink-soft', 'silk'], ['mulberry', 'thread'], ['ink-soft', 'thread'],
  ['mulberry', 'surface'], ['ink-soft', 'surface'], ['on-marigold', 'marigold'], ['leaf', 'silk'], ['ember', 'silk'], ['silk', 'mulberry'],
];

describe('palette contrast', () => {
  for (const [name, theme] of [['light', light], ['dark', dark]] as const) {
    it(`every text/background token pair is ≥ 4.5:1 in ${name}`, () => {
      for (const [fg, bg] of PAIRS) {
        expect(theme[fg], `--color-${fg}`).toBeDefined();
        expect(theme[bg], `--color-${bg}`).toBeDefined();
        expect(ratio(theme[fg], theme[bg]), `${fg} on ${bg} (${name})`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});
