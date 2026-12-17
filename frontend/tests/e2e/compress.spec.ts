import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { unzipSync, zipSync } from 'fflate';
import { ImageMagick, MagickFormat } from '@imagemagick/magick-wasm';
import { addFiles, downloadBytes, fixture } from './helpers';
import { initMagick } from './magick';

test.beforeAll(initMagick);

/** sample.docx with a heavy photo added under word/media (quality 98, about 400 KB). */
function heavyDocx(): Buffer {
  const entries = unzipSync(readFileSync(fixture('sample.docx')));
  entries['word/media/big.jpg'] = ImageMagick.read(readFileSync(fixture('photo.jpg')), (img) => ((img.quality = 98), img.write(MagickFormat.Jpeg, (d) => new Uint8Array(d))));
  return Buffer.from(zipSync(entries));
}

test('a Word file gets smaller and keeps its text untouched', async ({ page }) => {
  const input = heavyDocx();
  await page.goto('/');
  await addFiles(page, [{ name: 'report.docx', mimeType: '', buffer: input }]);
  await page.getByRole('button', { name: 'Compress' }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download report \(compressed\)\.docx/i }).click());
  expect(bytes.length).toBeLessThan(input.length);
  const before = unzipSync(input), after = unzipSync(bytes);
  expect(Object.keys(after)).toEqual(Object.keys(before));
  expect(Buffer.compare(after['word/document.xml'], before['word/document.xml'])).toBe(0);
  expect([...after['word/media/big.jpg'].subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
});

test('a Word file with nothing to shrink comes back as it was', async ({ page }) => {
  const input = readFileSync(fixture('sample.docx'));
  await page.goto('/');
  await addFiles(page, ['sample.docx']);
  await page.getByRole('button', { name: 'Compress' }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  await expect(page.getByText(/Already small, kept as is/)).toBeVisible();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download sample \(compressed\)\.docx/i }).click());
  expect(Buffer.compare(bytes, input)).toBe(0);
});

test('a mixed batch compresses in one go and zips', async ({ page }) => {
  await page.goto('/compress');
  await addFiles(page, ['photo.jpg', { name: 'report.docx', mimeType: '', buffer: heavyDocx() }, 'sample.pdf']);
  await page.getByRole('button', { name: /^convert 3 files/i }).click();
  await expect(page.getByText(/→/)).toHaveCount(3);
  const { bytes } = await downloadBytes(page, () => page.getByRole('button', { name: /download all/i }).click());
  expect(Object.keys(unzipSync(bytes)).sort()).toEqual(['photo (compressed).jpg', 'report (compressed).docx', 'sample (compressed).pdf']);
});

test('the Tools hub links to Compress', async ({ page }) => {
  await page.goto('/tools');
  await page.getByRole('link', { name: /compress files/i }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Compress files');
});
