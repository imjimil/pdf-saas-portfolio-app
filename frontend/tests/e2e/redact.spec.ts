import { test, expect } from '@playwright/test';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { addFiles, downloadBytes, expectNoSeriousA11y, pdfPageTexts } from './helpers';

async function letter() {
  const d = await PDFDocument.create();
  const font = await d.embedFont(StandardFonts.Helvetica);
  d.setTitle('alice@example.com');
  d.addPage([300, 400]).drawText('Write to alice@example.com today', { x: 20, y: 350, size: 12, font });
  d.addPage([300, 400]).drawText('Nothing secret here', { x: 20, y: 350, size: 12, font });
  return { name: 'letter.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await d.save()) };
}

test('find and redact removes an email for good and leaves other pages searchable', async ({ page }) => {
  await page.goto('/pdf?action=redact');
  await addFiles(page, [await letter()]);
  await expect(page.getByRole('button', { name: /^convert/i })).toBeDisabled();
  await page.getByLabel('What to find').selectOption('email');
  await page.getByRole('button', { name: 'Find' }).click();
  await expect(page.getByText('Found 1 match on 1 page.')).toBeVisible();
  await expectNoSeriousA11y(page);
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download letter \(redacted\)\.pdf/i }).click());
  expect(bytes.toString('latin1')).not.toContain('alice@example.com');
  const [first, second] = await pdfPageTexts(bytes);
  expect(first).not.toContain('alice');
  expect(second).toContain('Nothing secret here');
  expect((await PDFDocument.load(bytes)).getTitle()).toBeUndefined();
});

test('no matches leaves the boxes alone', async ({ page }) => {
  await page.goto('/pdf?action=redact');
  await addFiles(page, [await letter()]);
  await page.getByLabel('What to find').selectOption('card');
  await page.getByRole('button', { name: 'Find' }).click();
  await expect(page.getByText('No matches found.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^convert/i })).toBeDisabled();
});

test('tap to mark an area, then redact', async ({ page }) => {
  await page.goto('/pdf?action=redact');
  await addFiles(page, [await letter()]);
  await page.getByRole('img', { name: 'Page 1' }).click({ position: { x: 60, y: 60 } });
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download letter \(redacted\)\.pdf/i }).click());
  const [first] = await pdfPageTexts(bytes);
  expect(first.trim()).toBe(''); // the whole redacted page is now an image
});
