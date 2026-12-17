import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { ConvertError } from '../../convert/errors';

export type Cell = string | number | boolean | null;
export interface Table {
  columns: string[];
  rows: Cell[][];
  sheet?: string;
}

const text = (b: ArrayBuffer) => new TextDecoder().decode(b).replace(/^\uFEFF/, '');
const pad = (n: number) => String(n).padStart(2, '0');
/** SheetJS makes dates at local time; toISOString() would shift them into UTC (the wrong day east of it). */
function localDate(d: Date): string {
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const [h, m, sec] = [d.getHours(), d.getMinutes(), d.getSeconds()];
  return h || m || sec ? `${day} ${pad(h)}:${pad(m)}${sec ? `:${pad(sec)}` : ''}` : day;
}
/** Column names must be unique, or records would keep only the last of each. */
const uniqueColumns = (cols: string[]) => {
  const seen = new Map<string, number>();
  return cols.map((c) => {
    const n = (seen.get(c) ?? 0) + 1;
    seen.set(c, n);
    return n === 1 ? c : `${c}_${n}`;
  });
};
const cell = (v: unknown): Cell =>
  v === undefined || v === null ? null
  : v instanceof Date ? localDate(v)
  : typeof v === 'object' ? JSON.stringify(v)
  : (v as Cell);

/** Array of objects (or arrays) → one table; columns are the union of keys in first-seen order. */
export function fromRecords(data: unknown): Table {
  if (!Array.isArray(data)) data = [data];
  const list = data as unknown[];
  if (list.every(Array.isArray)) {
    const [head = [], ...rest] = list as unknown[][];
    return { columns: uniqueColumns(head.map(String)), rows: rest.map((r) => r.map(cell)) };
  }
  const columns: string[] = [];
  for (const r of list) if (r && typeof r === 'object') for (const k of Object.keys(r)) if (!columns.includes(k)) columns.push(k);
  if (!columns.length) columns.push('value');
  return {
    columns,
    rows: list.map((r) => (r && typeof r === 'object' ? columns.map((c) => cell((r as Record<string, unknown>)[c])) : [cell(r)])),
  };
}

function parseJson(s: string, what: string): unknown {
  try {
    return JSON.parse(s);
  } catch (e) {
    throw new ConvertError('corrupt', `This ${what} isn't valid: ${(e as Error).message}`);
  }
}

export function readTables(from: string, bytes: ArrayBuffer, header = true): Table[] {
  switch (from) {
    case 'csv':
    case 'tsv': {
      const res = Papa.parse<string[]>(text(bytes), { delimiter: from === 'tsv' ? '\t' : '', skipEmptyLines: 'greedy', dynamicTyping: false });
      if (res.errors.some((e) => e.type === 'Quotes')) throw new ConvertError('corrupt', `This ${from.toUpperCase()} has an unclosed quote on row ${res.errors[0].row! + 1}.`);
      const rows = res.data;
      const width = rows.reduce((w, r) => Math.max(w, r.length), 0); // not Math.max(...rows): WebKit caps argument counts
      const columns = header ? rows.shift() ?? [] : Array.from({ length: width }, (_, i) => `column${i + 1}`);
      // A number only if it survives the round trip: long ids and "1.50" stay text, exactly as written.
      return [{ columns: uniqueColumns(columns), rows: rows.map((r) => r.map((v) => (/^-?\d+(\.\d+)?$/.test(v) && String(Number(v)) === v ? Number(v) : v))) }];
    }
    case 'json': {
      const v = parseJson(text(bytes), 'JSON');
      // {"Sheet": [...], "Other": [...]} (our own multi-sheet output) → one table per key.
      if (v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).length > 0 && Object.values(v).every(Array.isArray))
        return Object.entries(v).map(([sheet, rows]) => ({ ...fromRecords(rows), sheet }));
      return [fromRecords(v)];
    }
    case 'ndjson':
      return [fromRecords(text(bytes).split(/\r?\n/).filter((l) => l.trim()).map((l, i) => parseJson(l, `NDJSON line ${i + 1}`)))];
    case 'xlsx':
    case 'xls':
    case 'ods':
    case 'html': {
      let wb: XLSX.WorkBook;
      try {
        wb = XLSX.read(bytes, { cellDates: true, dense: true });
      } catch (e) {
        throw new ConvertError('corrupt', `This spreadsheet couldn't be read: ${(e as Error).message}`);
      }
      return wb.SheetNames.map((name) => {
        const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, defval: null, raw: true, blankrows: false });
        return { ...fromRecords(aoa.length ? aoa : [[]]), sheet: name };
      });
    }
    default:
      throw new ConvertError('unsupported');
  }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const show = (v: Cell) => (v === null ? '' : String(v));
const records = (t: Table) => t.rows.map((r) => Object.fromEntries(t.columns.map((c, i) => [c, r[i] ?? null])));
const sqlIdent = (s: string) => `"${s.replace(/"/g, '""')}"`;
const sqlValue = (v: Cell) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : `'${v.replace(/'/g, "''")}'`);

/** Formats that hold one table per file: multi-sheet input becomes one file per sheet. */
export const ONE_TABLE_PER_FILE = new Set(['csv', 'tsv', 'ndjson']);

export function writeTables(to: string, tables: Table[], o: { delimiter?: string; pretty?: boolean; tableName?: string; header?: boolean }): Uint8Array | string {
  switch (to) {
    case 'csv':
    case 'tsv': {
      const t = tables[0];
      return Papa.unparse({ fields: t.columns, data: t.rows.map((r) => r.map(show)) }, { delimiter: to === 'tsv' ? '\t' : o.delimiter || ',', header: o.header !== false });
    }
    case 'ndjson':
      return records(tables[0]).map((r) => JSON.stringify(r)).join('\n') + '\n';
    case 'json': {
      const v = tables.length === 1 ? records(tables[0]) : Object.fromEntries(tables.map((t, i) => [t.sheet ?? `Sheet${i + 1}`, records(t)]));
      return JSON.stringify(v, null, o.pretty === false ? 0 : 2) + '\n';
    }
    case 'xlsx':
    case 'xls':
    case 'ods': {
      const wb = XLSX.utils.book_new();
      tables.forEach((t, i) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([t.columns, ...t.rows]), (t.sheet ?? `Sheet${i + 1}`).slice(0, 31)));
      return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: to === 'xls' ? 'biff8' : to }));
    }
    case 'html':
      return `<!doctype html>\n<html><head><meta charset="utf-8"><title>Data</title></head><body>\n${tables
        .map(
          (t) =>
            `${t.sheet && tables.length > 1 ? `<h2>${esc(t.sheet)}</h2>\n` : ''}<table>\n<thead><tr>${t.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>\n<tbody>\n${t.rows
              .map((r) => `<tr>${t.columns.map((_, i) => `<td>${esc(show(r[i] ?? null))}</td>`).join('')}</tr>`)
              .join('\n')}\n</tbody></table>`,
        )
        .join('\n')}\n</body></html>\n`;
    case 'md': {
      const md = (v: string) => v.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
      return tables
        .map((t) => `${t.sheet && tables.length > 1 ? `## ${t.sheet}\n\n` : ''}| ${t.columns.map(md).join(' | ')} |\n| ${t.columns.map(() => '---').join(' | ')} |\n${t.rows.map((r) => `| ${t.columns.map((_, i) => md(show(r[i] ?? null))).join(' | ')} |`).join('\n')}\n`)
        .join('\n');
    }
    case 'sql':
      return tables
        .map((t) => {
          const name = sqlIdent(tables.length > 1 && t.sheet ? t.sheet : o.tableName || 'data');
          const cols = t.columns.map(sqlIdent).join(', ');
          return t.rows.map((r) => `INSERT INTO ${name} (${cols}) VALUES (${t.columns.map((_, i) => sqlValue(r[i] ?? null)).join(', ')});`).join('\n');
        })
        .join('\n\n') + '\n';
    default:
      throw new ConvertError('unsupported');
  }
}
