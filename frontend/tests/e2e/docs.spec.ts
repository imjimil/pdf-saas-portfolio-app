import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { unzipSync } from 'fflate';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { createPandocInstance } from 'pandoc-wasm/core';
import { addFiles, downloadBytes, fixture, pickTarget } from './helpers';

const require = createRequire(import.meta.url);
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

async function docxWithImage(): Promise<Buffer> {
  const p = await createPandocInstance(readFileSync(require.resolve('pandoc-wasm/pandoc.wasm')));
  const r = await p.convert({ from: 'markdown', to: 'docx', 'output-file': 'o.docx' }, '# Trip\n\nA photo:\n\n![Dot](dot.png)\n', { 'dot.png': new Blob([readFileSync(fixture('sample.png'))]) });
  return Buffer.from(await (r.files['o.docx'] as Blob).arrayBuffer());
}

async function pdfWithPhoto(): Promise<Buffer> {
  const d = await PDFDocument.create();
  const font = await d.embedFont(StandardFonts.Helvetica);
  const page = d.addPage([595, 842]);
  page.drawText('Field notes', { x: 56, y: 760, size: 26, font });
  page.drawText('We saw the bridge at dawn.', { x: 56, y: 720, size: 11, font });
  page.drawImage(await d.embedJpg(readFileSync(fixture('photo.jpg'))), { x: 56, y: 400, width: 320, height: 240 });
  return Buffer.from(await d.save());
}

test('md to docx output is a zip containing word/document.xml', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, ['sample.md']);
  await page.getByRole('button', { name: /^\.docx/ }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download sample\.docx/i }).click());
  const zip = unzipSync(bytes);
  expect(Object.keys(zip)).toContain('word/document.xml');
  expect(new TextDecoder().decode(zip['word/document.xml'])).toMatch(/<w:t[^>]*>/);
});

test('docx with image to epub keeps image', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, [{ name: 'trip.docx', mimeType: DOCX, buffer: await docxWithImage() }]);
  await pickTarget(page, 'epub');
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download trip\.epub/i }).click());
  const names = Object.keys(unzipSync(bytes));
  expect(names.some((n) => /media\/.*\.png$/.test(n))).toBe(true);
});

test('docx to markdown zips the images next to the text', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, [{ name: 'trip.docx', mimeType: DOCX, buffer: await docxWithImage() }]);
  await page.getByRole('button', { name: /^\.md/ }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('button', { name: /download all/i }).click());
  const zip = unzipSync(bytes);
  const md = new TextDecoder().decode(zip['trip.md']);
  // GitHub Markdown writes sized images as <img src="…">, plain ones as ![](…).
  const ref = (md.match(/!\[[^\]]*\]\(([^)\s]+)/) ?? md.match(/<img src="([^"]+)"/))![1];
  expect(zip[ref]).toBeTruthy(); // the link points at a file that is in the zip
});

test('pdf to docx shows simplified-layout note before convert', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, [{ name: 'notes.pdf', mimeType: 'application/pdf', buffer: await pdfWithPhoto() }]);
  await page.getByRole('button', { name: /^\.docx/ }).click();
  await expect(page.getByText(/layout is simplified/i)).toBeVisible();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download notes\.docx/i }).click());
  const zip = unzipSync(bytes);
  const xml = new TextDecoder().decode(zip['word/document.xml']);
  expect(xml).toContain('Field notes');
  expect(xml).toContain('We saw the bridge at dawn.');
  expect(Object.keys(zip).some((n) => n.startsWith('word/media/'))).toBe(true); // the photo came along
});

test('plain text keeps its line breaks', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, [{ name: 'address.txt', mimeType: 'text/plain', buffer: Buffer.from('Ada Lovelace\n12 St James Square\nLondon\n\nThanks!\n') }]);
  await pickTarget(page, 'html');
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download address\.html/i }).click());
  expect(Buffer.from(bytes).toString()).toMatch(/Ada Lovelace<br \/>\s*12 St James Square<br \/>\s*London/);
});
