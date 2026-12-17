// @vitest-environment node
import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { run } from './index';
import type { Options } from '../../convert/types';

const enc = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;
const dec = (b: ArrayBuffer) => new TextDecoder().decode(b);
const convert = (from: string, to: string, name: string, bytes: ArrayBuffer, options: Options = {}) =>
  run({ kind: 'convert', from, to, files: [{ name, bytes }], options }, () => {});

describe('data engine', () => {
  it('csv to json round-trips including quotes, commas, newlines and UTF-8', async () => {
    const csv = 'name,note\nZoë,"says ""hi"", twice"\nAda,"line one\nline two"\n';
    const [json] = await convert('csv', 'json', 'people.csv', enc(csv));
    expect(json.name).toBe('people.json');
    expect(JSON.parse(dec(json.bytes))).toEqual([
      { name: 'Zoë', note: 'says "hi", twice' },
      { name: 'Ada', note: 'line one\nline two' },
    ]);
    const [back] = await convert('json', 'csv', 'people.json', json.bytes);
    expect(dec(back.bytes).trim().replace(/\r\n/g, '\n')).toBe(csv.trim());
  });

  it('xlsx with two sheets to csv yields two files', async () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['a'], [1]]), 'First');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['b'], [2]]), 'Second');
    const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const out = await convert('xlsx', 'csv', 'book.xlsx', bytes);
    expect(out.map((f) => f.name)).toEqual(['book - First.csv', 'book - Second.csv']);
    expect(dec(out[1].bytes).trim()).toBe('b\r\n2');
  });

  it('json array of objects to xlsx opens with SheetJS', async () => {
    const [x] = await convert('json', 'xlsx', 'rows.json', enc(JSON.stringify([{ id: 1, tags: ['a', 'b'] }, { id: 2, extra: true }])));
    const wb = XLSX.read(x.bytes);
    expect(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: null })).toEqual([
      ['id', 'tags', 'extra'],
      [1, '["a","b"]', null],
      [2, null, true],
    ]);
    expect(x.mime).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  });

  it('yaml to toml to json preserves nested values', async () => {
    const yaml = 'server:\n  host: example.org\n  ports: [80, 443]\nflags:\n  beta: true\n';
    const [toml] = await convert('yaml', 'toml', 'cfg.yaml', enc(yaml));
    const [json] = await convert('toml', 'json', 'cfg.toml', toml.bytes);
    expect(JSON.parse(dec(json.bytes))).toEqual({ server: { host: 'example.org', ports: [80, 443] }, flags: { beta: true } });
  });

  it('xml to json keeps attributes under @_', async () => {
    const [json] = await convert('xml', 'json', 'feed.xml', enc('<book id="7"><title>Dune</title></book>'));
    expect(JSON.parse(dec(json.bytes))).toEqual({ book: { '@_id': '7', title: 'Dune' } });
  });

  it('csv to sql escapes single quotes', async () => {
    const [sql] = await convert('csv', 'sql', 'shop.csv', enc("item,qty\nO'Brien's tea,3\n"), { tableName: 'orders' });
    expect(dec(sql.bytes)).toContain(`INSERT INTO "orders" ("item", "qty") VALUES ('O''Brien''s tea', 3);`);
  });

  it('malformed json throws corrupt', async () => {
    await expect(convert('json', 'yaml', 'bad.json', enc('{"a": '))).rejects.toMatchObject({ code: 'corrupt' });
  });
});

describe('xml output has one root element', () => {
  it('toml array of tables → xml', async () => {
    const { XMLValidator } = await import('fast-xml-parser');
    const toml = '[[rows]]\nregion = "North"\n\n[[rows]]\nregion = "South"\n';
    const [out] = await run({ kind: 'convert', from: 'toml', to: 'xml', files: [{ name: 'a.toml', bytes: new TextEncoder().encode(toml).buffer }], options: {} }, () => {});
    const xml = new TextDecoder().decode(out.bytes);
    expect(XMLValidator.validate(xml)).toBe(true);
    expect(xml).toMatch(/<root>\s*<rows>/);
  });
});

describe('large tables', () => {
  it('a 1,000,000-row csv converts without overflowing the call stack', async () => {
    const csv = 'n\n' + Array.from({ length: 1_000_000 }, (_, i) => i).join('\n');
    const [out] = await run({ kind: 'convert', from: 'csv', to: 'tsv', files: [{ name: 'big.csv', bytes: new TextEncoder().encode(csv).buffer }], options: {} }, () => {});
    expect(new TextDecoder().decode(out.bytes).split('\n').length).toBeGreaterThanOrEqual(1_000_001);
  }, 30_000);
});

const conv = async (from: string, to: string, data: string | ArrayBuffer) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data).buffer : data;
  const [out] = await run({ kind: 'convert', from, to, files: [{ name: `a.${from}`, bytes }], options: {} }, () => {});
  return new TextDecoder().decode(out.bytes);
};

describe('no silent data changes', () => {
  it('spreadsheet dates keep their calendar day in any time zone', async () => {
    const tz = process.env.TZ;
    for (const zone of ['Asia/Tokyo', 'America/Los_Angeles']) {
      process.env.TZ = zone;
      const ws = XLSX.utils.aoa_to_sheet([['when', 'at'], [new Date(2024, 2, 15), new Date(2024, 2, 15, 9, 30)]], { cellDates: true });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'S');
      const csv = await conv('xlsx', 'csv', XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
      expect(csv, zone).toContain('2024-03-15,2024-03-15 09:30');
    }
    process.env.TZ = tz;
  });
  it('long ids stay exact', async () => {
    expect(await conv('csv', 'json', 'id,v\n12345678901234567891,1.50\n')).toContain('"12345678901234567891"');
  });
  it('xml keeps leading zeros', async () => {
    expect(await conv('xml', 'json', '<a><zip>02134</zip></a>')).toContain('"02134"');
  });
  it('duplicate column names are both kept', async () => {
    const json = JSON.parse(await conv('csv', 'json', 'name,name\nAda,Lovelace\n'));
    expect(json[0]).toEqual({ name: 'Ada', name_2: 'Lovelace' });
  });
});

describe('toml has no empty value', () => {
  it('pairs into toml warn that empty fields are left out', async () => {
    const { pairs } = await import('./pairs');
    for (const p of pairs.filter((q) => q.to === 'toml')) expect(p.note, `${p.from}→toml`).toMatch(/empty .*left out/i);
  });
});
