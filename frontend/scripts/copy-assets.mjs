// Copies runtime assets engines fetch at run time into public/ (git-ignored). Runs before dev and build.
import { cpSync, mkdirSync } from 'node:fs';
const pdfjs = 'node_modules/pdfjs-dist';
mkdirSync('public/pdfjs', { recursive: true });
cpSync(`${pdfjs}/cmaps`, 'public/pdfjs/cmaps', { recursive: true });
for (const d of ['standard_fonts', 'wasm', 'iccs']) cpSync(`${pdfjs}/${d}`, `public/pdfjs/${d}`, { recursive: true });
console.log('assets copied');
