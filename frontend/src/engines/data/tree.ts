import { load as loadYaml, dump as dumpYaml } from 'js-yaml';
import { parse as parseToml, stringify as stringifyToml } from 'smol-toml';
import { XMLBuilder, XMLParser, XMLValidator } from 'fast-xml-parser';
import { ConvertError } from '../../convert/errors';

const XML = { ignoreAttributes: false, attributeNamePrefix: '@_', format: true, suppressEmptyNode: true };

export function readTree(from: string, bytes: ArrayBuffer): unknown {
  const s = new TextDecoder().decode(bytes).replace(/^\uFEFF/, '');
  try {
    switch (from) {
      case 'json':
        return JSON.parse(s);
      case 'yaml':
        return loadYaml(s);
      case 'toml':
        return parseToml(s);
      case 'xml': {
        const ok = XMLValidator.validate(s);
        if (ok !== true) throw new Error(`${ok.err.msg} (line ${ok.err.line})`);
        return new XMLParser(XML).parse(s);
      }
    }
  } catch (e) {
    throw new ConvertError('corrupt', `This ${from.toUpperCase()} isn't valid: ${(e as Error).message}`);
  }
  throw new ConvertError('unsupported');
}

const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date);

export function writeTree(to: string, value: unknown, pretty = true): string {
  switch (to) {
    case 'json':
      return JSON.stringify(value, null, pretty ? 2 : 0) + '\n';
    case 'yaml':
      return dumpYaml(value, { lineWidth: 100, noRefs: true });
    case 'toml':
      // TOML needs named keys at the top level; wrap anything else.
      return stringifyToml(isPlainObject(value) ? value : { items: value as never }) + '\n';
    case 'xml': {
      const rooted = isPlainObject(value) && Object.keys(value).filter((k) => !k.startsWith('?')).length === 1 ? value : { root: Array.isArray(value) ? { item: value } : value };
      return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLBuilder(XML).build(rooted);
    }
  }
  throw new ConvertError('unsupported');
}
