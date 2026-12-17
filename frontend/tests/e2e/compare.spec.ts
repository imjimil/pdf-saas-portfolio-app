import { test, expect, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { expectNoSeriousA11y } from './helpers';

async function doc(pages: string[], password?: string) {
  const d = await PDFDocument.create();
  const font = await d.embedFont(StandardFonts.Helvetica);
  for (const text of pages) d.addPage([300, 400]).drawText(text, { x: 20, y: 350, size: 14, font });
  if (password) d.encrypt({ userPassword: password, ownerPassword: password });
  return Buffer.from(await d.save());
}
async function compare(page: Page, a: Buffer, b: Buffer) {
  await page.goto('/compare');
  await page.getByLabel('Choose the original PDF').setInputFiles({ name: 'v1.pdf', mimeType: 'application/pdf', buffer: a });
  await page.getByLabel('Choose the changed PDF').setInputFiles({ name: 'v2.pdf', mimeType: 'application/pdf', buffer: b });
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
}

test('shows removed and added words, and a page only in the changed file', async ({ page }) => {
  await compare(page, await doc(['The rent is 500 dollars']), await doc(['The rent is 650 dollars', 'Signed copy']));
  await expect(page.getByText('Changes on 2 of 2 pages.')).toBeVisible();
  await expect(page.locator('del')).toHaveText('removed: 500');
  await expect(page.locator('ins').first()).toHaveText('added: 650');
  await expect(page.getByText('Only in the changed file')).toBeVisible();
  await expectNoSeriousA11y(page);
});

test('identical files have no differences', async ({ page }) => {
  const same = await doc(['Hello there']);
  await compare(page, same, same);
  await expect(page.getByText('No differences in the text.')).toBeVisible();
  await expect(page.locator('del, ins')).toHaveCount(0);
});

test('highlight changed areas draws an overlay', async ({ page }) => {
  await compare(page, await doc(['Version one']), await doc(['Version two']));
  await page.getByRole('checkbox', { name: 'Highlight changed areas' }).check();
  await expect(page.getByRole('img', { name: 'Changed page 1' })).toBeVisible();
  await expect(page.locator('canvas[aria-hidden="true"]')).toHaveCount(1);
});

test('asks for the password of the one file that needs it', async ({ page }) => {
  await compare(page, await doc(['Locked words'], 'pass1234'), await doc(['Locked words']));
  await expect(page.getByText(/^Original: /)).toBeVisible();
  await page.getByLabel('Password').fill('pass1234');
  await page.getByRole('button', { name: 'Open PDF' }).click();
  await expect(page.getByText('No differences in the text.')).toBeVisible();
});

test('a page with no text points to the visual check', async ({ page }) => {
  const blank = await PDFDocument.create();
  blank.addPage([300, 400]);
  const file = Buffer.from(await blank.save());
  await compare(page, file, file);
  await expect(page.getByText('No text on this page to compare. Use "Highlight changed areas" to compare how it looks.')).toBeVisible();
});
