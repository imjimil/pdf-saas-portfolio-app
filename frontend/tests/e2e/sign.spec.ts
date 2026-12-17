import { test, expect } from '@playwright/test';
import { PDFDocument } from '@cantoo/pdf-lib';
import { addFiles, downloadBytes, expectNoSeriousA11y, makePdf } from './helpers';

const pdfFile = async (name: string, rotate = 0) => ({ name, mimeType: 'application/pdf', buffer: await makePdf([[300, 400]], undefined, rotate) });
const hasImage = (b: Buffer) => /\/Subtype \/Image/.test(b.toString('latin1'));

test('type a signature, tap the page, get a signed pdf', async ({ page }) => {
  await page.goto('/pdf?action=sign');
  await addFiles(page, [await pdfFile('lease.pdf')]);
  await expect(page.getByRole('button', { name: /^convert/i })).toBeDisabled();
  await expect(page.getByText('Make your signature first.')).toBeVisible();
  await page.getByRole('radio', { name: 'Type' }).check();
  await page.getByLabel('Your name').fill('Ada Lovelace');
  await expect(page.getByText('Tap the page where your signature goes.')).toBeVisible();
  await page.getByRole('img', { name: 'Page 1' }).click();
  await expectNoSeriousA11y(page);
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download lease \(signed\)\.pdf/i }).click());
  expect(hasImage(bytes)).toBe(true);
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
});

test('keyboard only: add, move and resize the signature box', async ({ page }) => {
  await page.goto('/pdf?action=sign');
  await addFiles(page, [await pdfFile('form.pdf', 90)]);
  await page.getByRole('radio', { name: 'Type' }).check();
  await page.getByLabel('Your name').fill('Grace Hopper');
  await page.getByRole('button', { name: 'Add signature here' }).click();
  await page.getByRole('button', { name: 'Move signature 1 right' }).click();
  await page.getByRole('button', { name: 'Make signature 1 smaller' }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download form \(signed\)\.pdf/i }).click());
  expect(hasImage(bytes)).toBe(true);
});

test('remember the signature, then forget it', async ({ page }) => {
  await page.goto('/pdf?action=sign');
  await addFiles(page, [await pdfFile('a.pdf')]);
  await page.getByRole('radio', { name: 'Type' }).check();
  await page.getByLabel('Your name').fill('Ada');
  await page.getByRole('checkbox', { name: 'Remember on this device' }).check();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('burrow-signature'))).toMatch(/^data:image\/png/);
  await page.reload();
  await addFiles(page, [await pdfFile('b.pdf')]);
  await expect(page.getByRole('radio', { name: 'Saved' })).toBeVisible();
  await page.getByRole('button', { name: 'Forget saved signature' }).click();
  expect(await page.evaluate(() => localStorage.getItem('burrow-signature'))).toBeNull();
  await expect(page.getByRole('radio', { name: 'Saved' })).toHaveCount(0);
});
