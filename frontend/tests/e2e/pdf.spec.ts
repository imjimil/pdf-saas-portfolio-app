import { test, expect } from '@playwright/test';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { unzipSync } from 'fflate';
import { addFiles, downloadBytes, expectNoSeriousA11y } from './helpers';

async function pdf(sizes: [number, number][], password?: string) {
  const d = await PDFDocument.create();
  const font = await d.embedFont(StandardFonts.Helvetica);
  sizes.forEach(([w, h], i) => d.addPage([w, h]).drawText(`Page ${i + 1}`, { x: 20, y: h - 40, size: 18, font }));
  if (password) d.encrypt({ userPassword: password, ownerPassword: password });
  return Buffer.from(await d.save());
}
const file = (name: string, buffer: Buffer) => ({ name, mimeType: 'application/pdf', buffer });

test('encrypted pdf prompts for password then converts', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, [file('secret.pdf', await pdf([[300, 400]], 'hunter22'))]);
  await page.getByRole('button', { name: /^\.jpg/ }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  await expect(page.getByRole('alert')).toContainText(/password-protected/i);
  await page.getByLabel('Password').fill('wrong!');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('alert')).toContainText(/didn't work/i);
  await page.getByLabel('Password').fill('hunter22');
  await page.getByRole('button', { name: 'Try again' }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download secret\.jpg/i }).click());
  expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
});

test('organize: rotate page 2 and delete page 3, result has n-1 pages', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, [file('deck.pdf', await pdf([[300, 400], [300, 400], [300, 400], [300, 400]]))]);
  await page.getByRole('button', { name: 'Organize pages' }).click();
  await expect(page.getByRole('img', { name: 'Page 4' })).toBeVisible();
  await page.getByRole('button', { name: 'Rotate page 2' }).click();
  await page.getByRole('button', { name: 'Delete page 3' }).click();
  await expectNoSeriousA11y(page);
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download deck\.pdf/i }).click());
  const out = await PDFDocument.load(bytes);
  expect(out.getPageCount()).toBe(3);
  expect(out.getPages().map((p) => p.getRotation().angle)).toEqual([0, 90, 0]);
});

test('organize a password-protected pdf: open it in the page grid, then organize', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, [file('locked.pdf', await pdf([[300, 400], [300, 400], [300, 400]], 'pass1234'))]);
  await page.getByRole('button', { name: 'Organize pages' }).click();
  await expect(page.getByRole('button', { name: /^convert/i })).toBeDisabled(); // nothing to organize yet
  await page.getByLabel('Password').fill('pass1234');
  await page.getByRole('button', { name: 'Open PDF' }).click();
  await expect(page.getByRole('img', { name: 'Page 3' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete page 1' }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download locked\.pdf/i }).click());
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
});

test('pdf to jpg returns a zip of pages', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, [file('three.pdf', await pdf([[300, 400], [300, 400], [400, 300]]))]);
  await page.getByRole('button', { name: /^\.jpg/ }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('button', { name: /download all/i }).click());
  const entries = unzipSync(bytes);
  expect(Object.keys(entries).sort()).toEqual(['three-page-1.jpg', 'three-page-2.jpg', 'three-page-3.jpg']);
  for (const b of Object.values(entries)) expect([...b.subarray(0, 2)]).toEqual([0xff, 0xd8]);
});

test('merge reorder with buttons only', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, [file('a.pdf', await pdf([[200, 300]])), file('b.pdf', await pdf([[400, 300], [400, 300]]))]);
  await page.getByRole('button', { name: 'Merge into one' }).click();
  await page.getByRole('button', { name: 'Move b.pdf up' }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download b \(merged\)\.pdf/i }).click());
  const out = await PDFDocument.load(bytes);
  expect(out.getPages().map((p) => p.getSize().width)).toEqual([400, 400, 200]);
});

test('photos combine into one pdf', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, ['photo.jpg', 'sample.jpg']);
  await page.getByRole('button', { name: /^\.pdf/ }).click();
  await page.getByRole('button', { name: /^convert 2 files/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download photo \+ 1 more\.pdf/i }).click());
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
});

test('compress balanced shrinks a photo-heavy pdf in the browser', async ({ page }) => {
  const d = await PDFDocument.create();
  const { readFileSync } = await import('node:fs');
  const img = await d.embedJpg(readFileSync(new URL('../fixtures/photo.jpg', import.meta.url)));
  for (let i = 0; i < 3; i++) d.addPage([1600, 1200]).drawImage(img, { x: 0, y: 0, width: 1600, height: 1200 });
  const input = Buffer.from(await d.save());
  await page.goto('/');
  await addFiles(page, [file('photos.pdf', input)]);
  await page.getByRole('button', { name: 'Compress' }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  await expect(page.getByText(/→ .* \(−\d+%\)/)).toBeVisible();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download photos \(compressed\)\.pdf/i }).click());
  expect(bytes.length).toBeLessThan(input.length);
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(3);
});

test('a one-file tool with two PDFs says so and keeps Convert disabled', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, [file('a.pdf', await pdf([[300, 400]])), file('b.pdf', await pdf([[300, 400]]))]);
  await page.getByRole('button', { name: 'Organize pages' }).click();
  await expect(page.getByText('Organize pages works on one file at a time. Remove the others, or pick a different tool.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^convert/i })).toBeDisabled();
});

test('compress shows the saving, and a text-only pdf is kept as it is', async ({ page }) => {
  const text = await pdf([[300, 400]]);
  await page.goto('/pdf?action=compress');
  await addFiles(page, [file('notes.pdf', text)]);
  await page.getByRole('button', { name: /^convert/i }).click();
  await expect(page.getByText(/no change · Already small, kept as is/)).toBeVisible();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download notes \(compressed\)\.pdf/i }).click());
  expect(Buffer.compare(bytes, text)).toBe(0);
});
