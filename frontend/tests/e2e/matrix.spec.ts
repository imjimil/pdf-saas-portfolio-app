// Every pair and every PDF action, through the real engines in the browser, with each output validated.
// Drives window.__burrow (test builds only) instead of the UI: the UI flow has its own specs.
import { existsSync, readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { fixture } from './helpers';
import { validateOutput } from '../validate';
import { formatByExt } from '../../src/formats/formats';

test.skip(({ browserName }) => browserName !== 'chromium', 'engines are browser-independent; WebKit is covered by the per-engine specs');
test.describe.configure({ mode: 'parallel' });

type Out = { name: string; b64: string };
type Spec = { from: string; to: string; via?: string; engine: string };

async function ready(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => !!window.__burrow);
}

const pairsOf = (page: Page) => page.evaluate(() => window.__burrow!.PAIRS.map(({ from, to, via, engine }) => ({ from, to, via, engine })));

async function convert(page: Page, p: Spec, bytes: Buffer, options: Record<string, unknown> = {}): Promise<Out[]> {
  return page.evaluate(
    async ({ p, b64, options }) => {
      const c = window.__burrow!;
      const pair = c.PAIRS.find((q) => q.from === p.from && q.to === p.to)!;
      const defaults = Object.fromEntries((pair.options ?? []).map((f) => [f.key, f.default]));
      const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)).buffer;
      const out = await c.convertPair(pair, [{ name: `sample.${p.from}`, bytes }], { ...defaults, ...options }, () => {});
      return out.map((f) => {
        let s = '';
        const u = new Uint8Array(f.bytes);
        for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
        return { name: f.name, b64: btoa(s) };
      });
    },
    { p, b64: bytes.toString('base64'), options },
  );
}

/** Validates every output by its own extension; at least one must be the target format. */
async function check(target: string, outs: Out[]) {
  if (!outs.length) throw new Error('no output');
  let hit = false;
  for (const o of outs) {
    const id = formatByExt(o.name.split('.').pop()!)?.id ?? target;
    hit ||= id === target;
    await validateOutput(id, new Uint8Array(Buffer.from(o.b64, 'base64')));
  }
  if (!hit) throw new Error(`no .${target} among ${outs.map((o) => o.name).join(', ')}`);
}

async function sweep(page: Page, pairs: Spec[]) {
  const missing = new Set<string>();
  const failures: string[] = [];
  for (const p of pairs) {
    const file = fixture(`sample.${p.from}`);
    if (!existsSync(file)) {
      missing.add(`sample.${p.from}`);
      continue;
    }
    try {
      await check(p.to, await convert(page, p, readFileSync(file)));
    } catch (e) {
      failures.push(`${p.from} → ${p.to}${p.via ? ` (via ${p.via})` : ''}: ${String((e as Error).message ?? e).split('\n')[0].slice(0, 160)}`);
    }
  }
  expect([...missing], 'fixtures missing (run npm run fixtures)').toEqual([]);
  expect(failures).toEqual([]);
  return pairs.length;
}

// Camera RAW files are 1–20 MB and decode slowly. What differs between RAW formats is the decoder, so each
// is checked into jpg, png and pdf (a two-step pair); DNG alone goes to every target, covering every encoder
// for RAW input. Every other input format goes to every target.
const RAW = /^(arw|cr2|cr3|dng|nef|orf|pef|raf|rw2|srw)$/;
const RAW_TARGETS = new Set(['jpg', 'png', 'pdf']);
const HEAVY = /^(arw|cr2|cr3|dng|nef|orf|pef|raf|rw2|srw|heic|psd|xcf)$/;

// Split so Playwright runs the slices in parallel workers; each slice gets a fresh page and engines.
const SLICES: [string, (p: Spec) => boolean][] = [
  ['dng, heic, psd and xcf', (p) => p.engine === 'image' && HEAVY.test(p.from) && (p.from === 'dng' || !RAW.test(p.from))],
  ['other camera raw', (p) => p.engine === 'image' && RAW.test(p.from) && p.from !== 'dng'],
  ['image (a–j)', (p) => p.engine === 'image' && !HEAVY.test(p.from) && p.from < 'k'],
  ['image (k–z)', (p) => p.engine === 'image' && !HEAVY.test(p.from) && p.from >= 'k'],
  ['docs', (p) => p.engine === 'docs'],
  ['data and pdf', (p) => p.engine === 'data' || p.engine === 'pdf'],
  ['office', (p) => p.engine === 'office'],
];
/** Pairs a slice actually runs (see RAW above). */
const runs = (p: Spec) => !RAW.test(p.from) || p.from === 'dng' || RAW_TARGETS.has(p.to);

for (const [name, pick] of SLICES) {
  test(`every ${name} pair converts to a valid file`, async ({ page }) => {
    test.setTimeout(300_000);
    await ready(page);
    const pairs = (await pairsOf(page)).filter(pick).filter(runs);
    expect(pairs.length).toBeGreaterThan(0);
    test.info().annotations.push({ type: 'pairs', description: String(await sweep(page, pairs)) });
  });
}

test('every slice together covers every pair', async ({ page }) => {
  await ready(page);
  const pairs = await pairsOf(page);
  expect(pairs.filter((p) => !SLICES.some(([, pick]) => pick(p)))).toEqual([]);
});

const ONE_PX_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

test('every PDF action produces a valid PDF', async ({ page }) => {
  test.setTimeout(120_000);
  await ready(page);
  const pdf = readFileSync(fixture('sample.pdf')).toString('base64');
  const run = (action: string, options: Record<string, unknown>, inputs = [pdf]) =>
    page.evaluate(
      async ({ action, options, inputs }) => {
        const c = window.__burrow!;
        const a = c.ACTIONS.find((x) => x.id === action)!;
        const defaults = Object.fromEntries((a.options ?? []).map((f) => [f.key, f.default]));
        const files = inputs.map((b64, i) => ({ name: `in${i}.pdf`, bytes: Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)).buffer }));
        const out = await c.runJob(a.engine, { kind: 'action', action, from: 'pdf', files, options: { ...defaults, ...options } }, () => {});
        return out.map((f) => {
          let s = '';
          const u = new Uint8Array(f.bytes);
          for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
          return { name: f.name, b64: btoa(s) };
        });
      },
      { action, options, inputs },
    );
  const ids = await page.evaluate(() => window.__burrow!.ACTIONS.filter((a) => a.accepts.includes('pdf')).map((a) => a.id));
  const OPTIONS: Record<string, [Record<string, unknown>, string[]?]> = {
    merge: [{}, [pdf, pdf]],
    split: [{ mode: 'every-page' }],
    organize: [{ layout: [{ index: 0, rotate: 90 }] }],
    'fill-form': [{ fields: {} }],
    redact: [{ boxes: [{ page: 0, x: 0.1, y: 0.1, w: 0.3, h: 0.1 }] }],
    sign: [{ placement: { png: [...ONE_PX_PNG], boxes: [{ page: 0, x: 0.1, y: 0.1, w: 0.3, h: 0.1 }] } }],
    compress: [{}],
    protect: [{ newPassword: 'matrix-pw' }],
    watermark: [{}],
    'page-numbers': [{}],
  };
  const done: string[] = [];
  for (const id of ids.filter((x) => x !== 'unlock')) {
    expect(OPTIONS[id], `matrix has no inputs for action "${id}"`).toBeDefined();
    const [opts, inputs] = OPTIONS[id];
    await check('pdf', await run(id, opts, inputs));
    done.push(id);
  }
  const locked = (await run('protect', { newPassword: 'matrix-pw' }))[0].b64;
  expect(Buffer.from(locked, 'base64').toString('latin1')).toContain('/Encrypt');
  const unlocked = await run('unlock', { password: 'matrix-pw' }, [locked]);
  await check('pdf', unlocked);
  expect(Buffer.from(unlocked[0].b64, 'base64').toString('latin1')).not.toContain('/Encrypt');
  expect([...done, 'unlock'].sort()).toEqual([...ids].sort());
});

test('every image action produces a valid image', async ({ page }) => {
  await ready(page);
  const jpg = readFileSync(fixture('sample.jpg')).toString('base64');
  const run = (action: string, options: Record<string, unknown>) =>
    page.evaluate(
      async ({ action, options, jpg }) => {
        const c = window.__burrow!;
        const a = c.ACTIONS.find((x) => x.id === action)!;
        const defaults = Object.fromEntries((a.options ?? []).map((f) => [f.key, f.default]));
        const files = [{ name: 'in.jpg', bytes: Uint8Array.from(atob(jpg), (ch) => ch.charCodeAt(0)).buffer }];
        const out = await c.runJob(a.engine, { kind: 'action', action, from: 'jpg', files, options: { ...defaults, ...options } }, () => {});
        return out.map((f) => ({ name: f.name, b64: btoa(String.fromCharCode(...new Uint8Array(f.bytes))) }));
      },
      { action, options, jpg },
    );
  // The AI tools need their models and write PNG: ai.spec.ts covers them.
  const ids = await page.evaluate(() => window.__burrow!.ACTIONS.filter((a) => a.accepts.includes('jpg') && a.engine !== 'ai').map((a) => a.id));
  expect(ids.length).toBeGreaterThan(0);
  const done: string[] = [];
  for (const id of ids) {
    await check('jpg', await run(id, { size: '50%', box: { page: 0, x: 0.1, y: 0.1, w: 0.5, h: 0.5 } }));
    done.push(id);
  }
  expect(done.sort()).toEqual(ids.sort());
});

test('compare-text pairs pages and diffs them', async ({ page }) => {
  await ready(page);
  const pdf = readFileSync(fixture('sample.pdf')).toString('base64');
  const out = await page.evaluate(async (b64) => {
    const bytes = () => Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)).buffer;
    const files = [{ name: 'a.pdf', bytes: bytes() }, { name: 'b.pdf', bytes: bytes() }];
    const [json] = await window.__burrow!.runJob('pdf', { kind: 'action', action: 'compare-text', from: 'pdf', files, options: {} }, () => {});
    return JSON.parse(new TextDecoder().decode(json.bytes)) as { pages: { a: number | null; b: number | null; ops: { t: string }[] }[] };
  }, pdf);
  expect(out.pages.length).toBeGreaterThan(0);
  for (const [i, p] of out.pages.entries()) {
    expect([p.a, p.b]).toEqual([i + 1, i + 1]);
    expect(p.ops.every((o) => o.t === 'same')).toBe(true);
  }
});
