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
  await expect(page.getByTestId('run')).toBeDisabled();
  await page.getByLabel('What to find').selectOption('email');
  await page.getByRole('button', { name: 'Find' }).click();
  await expect(page.getByText('Found 1 match on 1 page.')).toBeVisible();
  await expectNoSeriousA11y(page);
  await page.getByTestId('run').click();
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
  await expect(page.getByTestId('run')).toBeDisabled();
});

test('tap to mark an area, then redact', async ({ page }) => {
  await page.goto('/pdf?action=redact');
  await addFiles(page, [await letter()]);
  await page.getByRole('img', { name: 'Page 1', exact: true }).click({ position: { x: 60, y: 60 } });
  await page.getByTestId('run').click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download letter \(redacted\)\.pdf/i }).click());
  const [first] = await pdfPageTexts(bytes);
  expect(first.trim()).toBe(''); // the whole redacted page is now an image
});

test('finds a name the PDF stores as separate words, and keeps marks after a page change', async ({ page }) => {
  const d = await PDFDocument.create();
  const font = await d.embedFont(StandardFonts.Helvetica);
  const p1 = d.addPage([300, 400]);
  // Two separate text draws: PDF.js reads them as two items, which the old finder missed.
  p1.drawText('Tenant:', { x: 20, y: 350, size: 12, font });
  p1.drawText('Jane', { x: 70, y: 350, size: 12, font });
  p1.drawText('Smith', { x: 70 + font.widthOfTextAtSize('Jane ', 12), y: 350, size: 12, font });
  d.addPage([300, 400]).drawText('Page two', { x: 20, y: 350, size: 12, font });
  await page.goto('/pdf?action=redact');
  await addFiles(page, [{ name: 'lease.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await d.save()) }]);
  await page.getByLabel('Words to find').fill('jane smith');
  await page.getByRole('button', { name: 'Find' }).click();
  await expect(page.getByText(/Found 1 match on 1 page/)).toBeVisible();
  await page.getByRole('button', { name: 'Next page' }).click();
  await page.getByRole('button', { name: 'Previous page' }).click();
  await expect(page.getByRole('group', { name: 'Redaction 1 on page 1' })).toBeVisible();
  await page.getByTestId('run').click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download lease \(redacted\)\.pdf/i }).click());
  const [first, second] = await pdfPageTexts(bytes);
  expect(first).not.toMatch(/Jane|Smith/);
  expect(second).toContain('Page two');
});

test('a redaction can be any shape, removed, and brought back', async ({ page }) => {
  await page.goto('/pdf?action=redact');
  await addFiles(page, [await letter()]);
  await page.getByRole('button', { name: 'Add redaction here' }).click();
  const box = page.getByRole('group', { name: 'Redaction 1 on page 1' });
  const before = (await box.boundingBox())!;
  await page.getByRole('button', { name: 'Make redaction 1 taller' }).click();
  await page.getByRole('button', { name: 'Make redaction 1 taller' }).click();
  const after = (await box.boundingBox())!;
  expect(after.height).toBeGreaterThan(before.height * 1.15);
  expect(Math.abs(after.width - before.width)).toBeLessThan(1);
  await page.getByRole('button', { name: 'Remove redaction 1' }).click();
  await expect(box).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(box).toBeVisible();
});
