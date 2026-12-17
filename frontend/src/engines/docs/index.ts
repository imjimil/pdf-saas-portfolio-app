import { createPandocInstance, type PandocInstance } from 'pandoc-wasm/core';
import { loadEngineFile } from '../../convert/assets';
import { ConvertError } from '../../convert/errors';
import type { InputFile, Job, OutputFile, Progress } from '../../convert/types';
import { FORMATS, formatByExt } from '../../formats/formats';
import { pdfToMarkdown } from './pdfToMarkdown';

let instance: Promise<PandocInstance> | undefined;
const pandoc = () =>
  (instance ??= loadEngineFile('pandoc', 'pandoc.wasm', () => {})
    .then((b) => b.arrayBuffer())
    .then(createPandocInstance)
    .catch((e) => {
      instance = undefined;
      throw e;
    }));

/** Burrow format id → pandoc reader / writer name, where they differ. */
// Plain text keeps every line break (addresses, lists, poems); it's escaped before pandoc reads it.
const READER: Record<string, string> = { md: 'markdown', txt: 'markdown+hard_line_breaks' };
const WRITER: Record<string, string> = { md: 'gfm', txt: 'plain' };
const BINARY_OUT = new Set(['docx', 'odt', 'epub', 'pptx']);
const BINARY_IN = new Set(['docx', 'odt', 'epub']);
const STANDALONE = new Set(['html', 'latex', 'rtf', 'docbook']);

const base = (n: string) => n.replace(/\.[^.]+$/, '') || 'document';
const ext = (id: string) => FORMATS[id]?.ext[0] ?? id;
/** Plain text has no markup: escape everything Markdown would otherwise interpret. */
const escapeText = (t: string) => t.replace(/([\\`*_{}[\]()<>#+\-.!|~^$])/g, '\\$1');

async function blobOut(name: string, b: Blob | string): Promise<OutputFile> {
  const bytes = typeof b === 'string' ? new TextEncoder().encode(b).buffer : await b.arrayBuffer();
  return { name, mime: formatByExt(name.split('.').pop() ?? '')?.mime ?? 'application/octet-stream', bytes: bytes as ArrayBuffer };
}

async function convertOne(f: InputFile, from: string, to: string, password?: string): Promise<OutputFile[]> {
  const p = await pandoc();
  const name = base(f.name);
  const media = `${name}_files`;
  const files: Record<string, string | Blob> = { 'burrow-meta.yaml': `title: ${JSON.stringify(name)}\npagetitle: ${JSON.stringify(name)}\n` };
  let reader = READER[from] ?? from;

  if (from === 'pdf') {
    const { markdown, images } = await pdfToMarkdown(f.bytes, password, name);
    if (to === 'md') return [await blobOut(`${name}.md`, markdown), ...(await Promise.all(Object.entries(images).map(([n, b]) => blobOut(n, b))))];
    Object.assign(files, images, { 'input.md': markdown });
    reader = 'markdown';
  } else if (BINARY_IN.has(from)) files[`input.${from}`] = new Blob([f.bytes]);
  else {
    const text = new TextDecoder('utf-8').decode(f.bytes).replace(/^\uFEFF/, '');
    files[`input.${from}`] = from === 'txt' ? escapeText(text) : text;
  }
  const input = Object.keys(files).find((k) => k.startsWith('input.'))!;
  const out = `output.${ext(to)}`;
  const textOut = !BINARY_OUT.has(to);

  let r;
  try {
    r = await p.convert(
      {
        from: reader,
        to: WRITER[to] ?? to,
        'input-files': [input],
        'metadata-files': ['burrow-meta.yaml'], // a fallback title only: the document's own title wins
        ...(BINARY_OUT.has(to) && { 'output-file': out }),
        ...(STANDALONE.has(to) && { standalone: true }),
        ...(to === 'html' && { 'embed-resources': true }),
        ...(textOut && to !== 'html' && BINARY_IN.has(from) && { 'extract-media': media }),
      },
      null,
      files,
    );
  } catch (e) {
    instance = undefined; // a trapped wasm instance can't be trusted for the next file
    throw e;
  }
  const result = BINARY_OUT.has(to) ? r.files[out] : r.stdout;
  if (/^ERROR/m.test(r.stderr) || !result || (typeof result !== 'string' && !result.size)) {
    const why = r.stderr.replace(/^ERROR:\s*/m, '').split('\n')[0];
    throw new ConvertError('corrupt', `${f.name} couldn't be read as ${FORMATS[from]?.label ?? from}${why ? ` (${why})` : ''}.`);
  }
  const extras = textOut ? await Promise.all(Object.entries(r.mediaFiles).map(([n, b]) => blobOut(n, b))) : [];
  return [await blobOut(`${name}.${ext(to)}`, result as Blob | string), ...extras];
}

export async function run(job: Job, progress: Progress): Promise<OutputFile[]> {
  if (job.kind !== 'convert') throw new ConvertError('unsupported');
  const out: OutputFile[] = [];
  for (const [i, f] of job.files.entries()) {
    out.push(...(await convertOne(f, job.from, job.to, job.options.password as string | undefined)));
    progress((i + 1) / job.files.length);
  }
  return out;
}
