import type { Action, OptionField, Pair } from '../../convert/types';

const MAX = 200;
const pages: OptionField = { key: 'pages', label: 'Pages', type: 'pages', default: '', help: 'Leave empty for all pages.' };
const dpi: OptionField = {
  key: 'dpi', label: 'Image quality', type: 'select', default: '150',
  choices: [{ value: '72', label: 'Screen (72 dpi)' }, { value: '150', label: 'Standard (150 dpi)' }, { value: '300', label: 'Print (300 dpi)' }],
};
const quality: OptionField = { key: 'quality', label: 'JPG quality', type: 'range', default: 85, min: 40, max: 100 };
const toPdf: OptionField[] = [
  { key: 'combine', label: 'Combine into one PDF', type: 'toggle', default: true },
  { key: 'pageSize', label: 'Page size', type: 'select', default: 'a4', choices: [{ value: 'a4', label: 'A4' }, { value: 'letter', label: 'US Letter' }, { value: 'fit', label: 'Same as image' }] },
  { key: 'margin', label: 'Margin', type: 'select', default: '24', choices: [{ value: '0', label: 'None' }, { value: '24', label: 'Small' }, { value: '54', label: 'Large' }] },
];
const password: OptionField = { key: 'password', label: 'Password', type: 'password', default: '' };

export const pairs: Pair[] = [
  { from: 'pdf', to: 'jpg', engine: 'pdf', maxMB: MAX, popular: true, options: [dpi, quality, pages] },
  { from: 'pdf', to: 'png', engine: 'pdf', maxMB: MAX, popular: true, options: [dpi, pages] },
  { from: 'pdf', to: 'txt', engine: 'pdf', maxMB: MAX, note: 'Only the text is kept. Scanned pages without a text layer come out empty.' },
  { from: 'jpg', to: 'pdf', engine: 'pdf', maxMB: MAX, popular: true, batch: true, options: toPdf },
  { from: 'png', to: 'pdf', engine: 'pdf', maxMB: MAX, popular: true, batch: true, options: toPdf },
];

export const actions: Action[] = [
  { id: 'merge', cta: 'Merge PDFs', label: 'Merge into one', summary: 'Join PDFs in the order you choose.', engine: 'pdf', accepts: ['pdf'], page: 'pdf', multiple: true, maxMB: MAX },
  {
    id: 'split', cta: 'Split PDF', label: 'Split', summary: 'Pull out pages, or one file per page.', engine: 'pdf', accepts: ['pdf'], page: 'pdf', maxMB: MAX,
    options: [
      { key: 'mode', label: 'How to split', type: 'select', default: 'ranges', choices: [{ value: 'ranges', label: 'By page ranges' }, { value: 'every-page', label: 'Every page into its own PDF' }] },
      { key: 'ranges', label: 'Page ranges', type: 'pages', default: '', help: 'Each range becomes its own PDF, e.g. 1-3, 5.' },
    ],
  },
  { id: 'organize', cta: 'Save pages', label: 'Organize pages', summary: 'Reorder, rotate or delete pages.', engine: 'pdf', accepts: ['pdf'], page: 'pdf', panel: 'pages', single: true, maxMB: MAX },
  { id: 'sign', cta: 'Sign PDF', label: 'Sign', summary: 'Add your signature anywhere on the page.', engine: 'pdf', accepts: ['pdf'], page: 'pdf', single: true, panel: 'place', maxMB: MAX },
  {
    id: 'redact', cta: 'Redact for good', label: 'Redact', summary: 'Black out text and areas for good, not just cover them.', engine: 'pdf', accepts: ['pdf'], page: 'pdf', single: true, panel: 'redact', maxMB: MAX,
    options: [{
      key: 'dpi', label: 'Redacted page quality', type: 'select', default: '200',
      choices: [{ value: '150', label: 'Standard (150 dpi)' }, { value: '200', label: 'Sharp (200 dpi)' }, { value: '300', label: 'Print (300 dpi)' }],
    }],
  },
  {
    id: 'fill-form', cta: 'Save filled form', label: 'Fill in form', summary: 'Type into a PDF form and save it.', engine: 'pdf', accepts: ['pdf'], page: 'pdf', single: true, panel: 'form', maxMB: MAX,
    options: [{ key: 'flatten', label: 'Lock the answers', type: 'toggle', default: false, help: 'Turns the answers into plain text so they can no longer be changed.' }],
  },
  {
    id: 'compress', cta: 'Compress', label: 'Compress', summary: 'Make the file smaller.', engine: 'pdf', accepts: ['pdf'], page: 'pdf', showSaving: true, maxMB: MAX,
    options: [{
      key: 'level', label: 'Compression', type: 'select', default: 'balanced',
      choices: [{ value: 'light', label: 'Light (no quality change)' }, { value: 'balanced', label: 'Balanced' }, { value: 'strong', label: 'Strong (smallest file)' }],
    }],
  },
  {
    id: 'protect', cta: 'Add password', label: 'Add password', summary: 'Encrypt with AES-256.', engine: 'pdf', accepts: ['pdf'], page: 'pdf', maxMB: MAX,
    options: [
      { key: 'newPassword', label: 'New password', type: 'password', default: '', help: 'At least 4 characters. Burrow never sees or stores it.' },
      { key: 'printing', label: 'Allow printing', type: 'toggle', default: true },
      { key: 'copying', label: 'Allow copying text', type: 'toggle', default: false },
      { key: 'editing', label: 'Allow editing', type: 'toggle', default: false },
    ],
  },
  { id: 'unlock', cta: 'Remove password', label: 'Remove password', summary: 'Save an unlocked copy.', engine: 'pdf', accepts: ['pdf'], page: 'pdf', maxMB: MAX, options: [password] },
  {
    id: 'watermark', cta: 'Add watermark', label: 'Watermark', summary: 'Stamp text on every page.', engine: 'pdf', accepts: ['pdf'], page: 'pdf', maxMB: MAX,
    options: [
      { key: 'text', label: 'Watermark text', type: 'text', default: 'CONFIDENTIAL' },
      { key: 'position', label: 'Position', type: 'select', default: 'diagonal', choices: [{ value: 'diagonal', label: 'Diagonal' }, { value: 'center', label: 'Center' }, { value: 'tile', label: 'Tiled' }, { value: 'footer', label: 'Footer' }] },
      { key: 'opacity', label: 'Opacity', type: 'range', default: 25, min: 5, max: 100 },
    ],
  },
  {
    id: 'page-numbers', cta: 'Add page numbers', label: 'Page numbers', summary: 'Number every page.', engine: 'pdf', accepts: ['pdf'], page: 'pdf', maxMB: MAX,
    options: [
      { key: 'position', label: 'Position', type: 'select', default: 'bottom-center', choices: [{ value: 'bottom-center', label: 'Bottom center' }, { value: 'bottom-right', label: 'Bottom right' }, { value: 'top-right', label: 'Top right' }] },
      { key: 'format', label: 'Style', type: 'select', default: 'n', choices: [{ value: 'n', label: '1, 2, 3' }, { value: 'n-of-total', label: '1 of 12' }] },
      { key: 'startAt', label: 'Start at', type: 'text', default: '1' },
    ],
  },
];
