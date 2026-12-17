import type { OptionField, Pair } from '../../convert/types';

export const TREE = new Set(['json', 'yaml', 'toml', 'xml']);
// Spreadsheet ↔ spreadsheet goes to the office engine, which keeps styles, merged cells and charts.
const SHEETS = new Set(['xlsx', 'xls', 'ods']);
const TABLE_IN = ['csv', 'tsv', 'json', 'ndjson', 'xlsx', 'xls', 'ods', 'html'];
const TABLE_OUT = ['csv', 'tsv', 'json', 'ndjson', 'xlsx', 'xls', 'ods', 'html', 'md', 'sql'];
const POPULAR = new Set(['csv>xlsx', 'xlsx>csv', 'json>csv', 'csv>json', 'xlsx>json', 'json>yaml', 'yaml>json']);
const SPREADSHEET = new Set(['xlsx', 'xls', 'ods', 'html']);

const header: OptionField = { key: 'header', label: 'First row is a header', type: 'toggle', default: true };
const pretty: OptionField = { key: 'pretty', label: 'Pretty-print', type: 'toggle', default: true };

function optionsFor(from: string, to: string): OptionField[] {
  const o: OptionField[] = [];
  if (from === 'csv' || from === 'tsv') o.push(header);
  if (to === 'csv')
    o.push({ key: 'delimiter', label: 'Separator', type: 'select', default: ',', choices: [{ value: ',', label: 'Comma' }, { value: ';', label: 'Semicolon (European Excel)' }, { value: '|', label: 'Pipe' }] });
  if (to === 'json') o.push(pretty);
  if (to === 'sql') o.push({ key: 'tableName', label: 'Table name', type: 'text', default: 'data' });
  return o;
}

const note = (from: string, to: string) =>
  SPREADSHEET.has(from) && !SPREADSHEET.has(to) && to !== 'json' && to !== 'md' && to !== 'sql'
    ? 'Values are kept; formulas, colours and formatting are not. Each sheet becomes its own file.'
    : SPREADSHEET.has(from)
      ? 'Values are kept; formulas, colours and formatting are not.'
      : undefined;

export const pairs: Pair[] = [
  ...TABLE_IN.flatMap((from) =>
    // html → md belongs to the docs engine, which converts the whole page, not just its tables.
    TABLE_OUT.filter((to) => to !== from && !(TREE.has(from) && TREE.has(to)) && !(from === 'html' && to === 'md') && !(SHEETS.has(from) && SHEETS.has(to))).map((to) => ({
      from, to, engine: 'data' as const, maxMB: 100, popular: POPULAR.has(`${from}>${to}`), options: optionsFor(from, to), note: note(from, to),
    })),
  ),
  ...[...TREE].flatMap((from) =>
    [...TREE].filter((to) => to !== from).map((to) => ({
      from, to, engine: 'data' as const, maxMB: 100, popular: POPULAR.has(`${from}>${to}`), options: to === 'json' ? [pretty] : [],
      note: to === 'toml' ? 'TOML has no empty value, so empty (null) fields are left out. A top-level list is placed under "items".' : undefined,
    })),
  ),
];
