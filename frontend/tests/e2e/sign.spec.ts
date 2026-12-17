import { test, expect } from '@playwright/test';
import { PDFDict, PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { addFiles, downloadBytes, expectNoSeriousA11y, makePdf } from './helpers';

const pdfFile = async (name: string, rotate = 0) => ({ name, mimeType: 'application/pdf', buffer: await makePdf([[300, 400]], undefined, rotate) });
const hasImage = (b: Buffer) => /\/Subtype \/Image/.test(b.toString('latin1'));

test('type a signature, tap the page, get a signed pdf', async ({ page }) => {
  await page.goto('/pdf?action=sign');
  await addFiles(page, [await pdfFile('lease.pdf')]);
  await expect(page.getByTestId('run')).toBeDisabled();
  await expect(page.getByText('Make your signature first.')).toBeVisible();
  await page.getByRole('radio', { name: 'Type' }).check();
  await page.getByLabel('Your name').fill('Ada Lovelace');
  await expect(page.getByText('Tap the page where your signature goes.')).toBeVisible();
  await page.getByRole('img', { name: 'Page 1', exact: true }).click();
  await expectNoSeriousA11y(page);
  await page.getByTestId('run').click();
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
  await page.getByTestId('run').click();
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

test('the page to sign sits in the main column, not the sidebar', async ({ page }) => {
  await page.goto('/pdf?action=sign');
  await addFiles(page, [await pdfFile('wide.pdf')]);
  const stage = page.getByRole('img', { name: 'Page 1', exact: true });
  await expect(stage).toBeVisible();
  await expect(page.getByTestId('run')).toHaveText('Sign PDF');
  const vw = page.viewportSize()!.width;
  const box = (await stage.boundingBox())!;
  if (vw >= 768) {
    // Beside the sidebar on wide screens: the page starts in the left part of the layout.
    const aside = (await page.getByRole('complementary', { name: 'Conversion settings' }).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(aside.x);
  } else {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vw);
  }
});

test('a long pdf opens fast, and the last page can be picked and signed', async ({ page }) => {
  const sizes = Array.from({ length: 60 }, () => [300, 400] as [number, number]);
  await page.goto('/pdf?action=sign');
  await addFiles(page, [{ name: 'long.pdf', mimeType: 'application/pdf', buffer: await makePdf(sizes) }]);
  await page.getByRole('radio', { name: 'Type' }).check();
  await page.getByLabel('Your name').fill('Ada');
  await page.getByLabel('Page', { exact: true }).selectOption({ label: 'Page 60 of 60' });
  await page.getByRole('img', { name: 'Page 60' }).click();
  await expect(page.getByRole('group', { name: 'Signature 1 on page 60' })).toBeVisible();
  await page.getByTestId('run').click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download long \(signed\)\.pdf/i }).click());
  const doc = await PDFDocument.load(bytes);
  const signed = (i: number) => (doc.getPage(i).node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict)?.keys().length ?? 0) > 0;
  expect(signed(59)).toBe(true);
  expect(signed(0)).toBe(false);
});
