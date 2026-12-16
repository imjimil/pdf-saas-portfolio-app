import type { Pair } from '../../convert/types';

export const READ = ['md', 'html', 'docx', 'odt', 'rtf', 'epub', 'latex', 'rst', 'org', 'asciidoc', 'typst', 'ipynb', 'txt', 'mediawiki', 'textile', 'docbook', 'fb2', 'opml'];
export const WRITE = ['md', 'html', 'docx', 'odt', 'rtf', 'epub', 'latex', 'rst', 'org', 'asciidoc', 'typst', 'ipynb', 'txt', 'mediawiki', 'textile', 'docbook', 'fb2', 'pptx'];
/** Word-processor to word-processor keeps page layout only in LibreOffice, so the office engine owns these. */
const OFFICE = new Set(['docx', 'odt', 'rtf']);
const POPULAR = new Set(['md>docx', 'docx>md', 'html>docx', 'docx>html', 'epub>docx', 'ipynb>html', 'pdf>docx']);
const MAX = 60;
const PDF_NOTE = 'Layout is simplified — text, headings, lists and images are kept.';

export const pairs: Pair[] = [
  ...READ.flatMap((from) =>
    WRITE.filter((to) => to !== from && !(OFFICE.has(from) && OFFICE.has(to))).map((to): Pair => ({
      from, to, engine: 'docs', maxMB: MAX, popular: POPULAR.has(`${from}>${to}`) || undefined,
    })),
  ),
  ...['docx', 'epub', 'md', 'html'].map((to): Pair => ({ from: 'pdf', to, engine: 'docs', maxMB: 100, note: PDF_NOTE, popular: POPULAR.has(`pdf>${to}`) || undefined })),
];
