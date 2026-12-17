import { findAction, findPair } from '../convert/pairs';

/**
 * The target a tool or pair page preselects for files of format `from`:
 * the first listed action that accepts it, else the page's target pair. Anything else stays unpicked.
 */
export function presetFor(from: string, initial: { target?: string; actions?: string[] }): string | undefined {
  const action = initial.actions?.find((id) => findAction(id)?.accepts.includes(from));
  if (action) return `action:${action}`;
  return initial.target && findPair(from, initial.target) ? initial.target : undefined;
}
