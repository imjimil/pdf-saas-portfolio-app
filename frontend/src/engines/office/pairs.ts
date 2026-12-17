import type { Pair } from '../../convert/types';

/** Families LibreOffice converts within, keeping page layout, styles and charts. */
const GROUPS = [['doc', 'docx', 'odt', 'rtf'], ['xls', 'xlsx', 'ods'], ['ppt', 'pptx', 'odp']];
const POPULAR = new Set(['docx>pdf', 'xlsx>pdf', 'pptx>pdf', 'doc>docx']);
const MAX = 50;
const pair = (from: string, to: string): Pair => ({ from, to, engine: 'office', maxMB: MAX, popular: POPULAR.has(`${from}>${to}`) || undefined });

export const pairs: Pair[] = [
  ...GROUPS.flatMap((g) => g.flatMap((from) => [pair(from, 'pdf'), ...g.filter((to) => to !== from).map((to) => pair(from, to))])),
  ...['html', 'txt', 'csv'].map((from) => pair(from, 'pdf')),
  { from: 'md', to: 'pdf', engine: 'office', via: 'html', maxMB: MAX }, // pandoc md→html, then LibreOffice html→pdf
];
