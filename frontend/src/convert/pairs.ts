import { FORMATS, type Family } from '../formats/formats';
import type { Action, Pair } from './types';

// Each engine declares its pairs in a tiny data-only module, so the registry never pulls in engine code.
const decls = import.meta.glob<{ pairs?: Pair[]; actions?: Action[] }>('../engines/*/pairs.ts', { eager: true });

export const PAIRS: Pair[] = Object.values(decls).flatMap((m) => m.pairs ?? []);
export const ACTIONS: Action[] = Object.values(decls).flatMap((m) => m.actions ?? []);

const FAMILY_ORDER: Family[] = ['pdf', 'office', 'image', 'document', 'spreadsheet', 'data', 'ebook', 'vector', 'raw'];
const rank = (id: string) => FAMILY_ORDER.indexOf(FORMATS[id]?.family);

export function targetsFor(from: string, pairs: Pair[] = PAIRS): Pair[] {
  return pairs
    .filter((p) => p.from === from)
    .sort(
      (a, b) =>
        Number(!!b.popular) - Number(!!a.popular) ||
        rank(a.to) - rank(b.to) ||
        (FORMATS[a.to]?.label ?? a.to).localeCompare(FORMATS[b.to]?.label ?? b.to),
    );
}

const BY_SLUG = new Map(PAIRS.map((p) => [pairSlug(p), p]));
// Options apply to a via pair's final leg, so that leg's options are the ones to show.
for (const p of PAIRS) if (p.via && !p.options) p.options = BY_SLUG.get(`${p.via}-to-${p.to}`)?.options;

export function findPair(from: string, to: string): Pair | undefined {
  return BY_SLUG.get(`${from}-to-${to}`);
}

export function pairSlug(p: Pick<Pair, 'from' | 'to'>): string {
  return `${p.from}-to-${p.to}`;
}

export function parsePairSlug(slug: string): Pair | undefined {
  return BY_SLUG.get(slug.toLowerCase());
}

/** Actions that work on this format, in registry order. */
export const actionsFor = (from: string): Action[] => ACTIONS.filter((a) => a.accepts.includes(from));

export const findAction = (id: string): Action | undefined => ACTIONS.find((a) => a.id === id);

/** The format an action writes for a given input; same as the input unless the action converts. */
export const actionOutput = (a: Action, from: string): string => a.output?.[from] ?? from;
