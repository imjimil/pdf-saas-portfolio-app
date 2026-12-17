import { test, expect } from '@playwright/test';
import { PDFDocument, PDFName, PDFString } from '@cantoo/pdf-lib';
import { addFiles, downloadBytes, expectNoSeriousA11y, makePdf, openOptions } from './helpers';

async function formFile() {
  const d = await PDFDocument.create();
  const page = d.addPage([400, 400]);
  const form = d.getForm();
  const name = form.createTextField('name');
  name.addToPage(page, { x: 20, y: 340, width: 200, height: 20 });
  name.acroField.dict.set(PDFName.of('TU'), PDFString.of('Full name'));
  form.createCheckBox('agree').addToPage(page, { x: 20, y: 300, width: 14, height: 14 });
  const size = form.createDropdown('size');
  size.addOptions(['S', 'M', 'L']);
  size.addToPage(page, { x: 20, y: 260, width: 80, height: 20 });
  return { name: 'apply.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await d.save()) };
}

test('fill a form and keep it editable', async ({ page }) => {
  await page.goto('/pdf?action=fill-form');
  await addFiles(page, [await formFile()]);
  await page.getByLabel('Full name').fill('Ada Lovelace');
  await page.getByLabel('agree').check();
  await page.getByLabel('size').selectOption('L');
  await expectNoSeriousA11y(page);
  await page.getByTestId('run').click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download apply \(filled\)\.pdf/i }).click());
  const form = (await PDFDocument.load(bytes)).getForm();
  expect(form.getTextField('name').getText()).toBe('Ada Lovelace');
  expect(form.getCheckBox('agree').isChecked()).toBe(true);
  expect(form.getDropdown('size').getSelected()).toEqual(['L']);
});

test('lock the answers', async ({ page }) => {
  await page.goto('/pdf?action=fill-form');
  await addFiles(page, [await formFile()]);
  await page.getByLabel('Full name').fill('Ada');
  const close = await openOptions(page);
  await page.getByRole('switch', { name: 'Lock the answers' }).click();
  await close();
  await page.getByTestId('run').click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download apply \(filled\)\.pdf/i }).click());
  expect((await PDFDocument.load(bytes)).getForm().getFields()).toHaveLength(0);
});

test('a pdf without fields says so', async ({ page }) => {
  await page.goto('/pdf?action=fill-form');
  await addFiles(page, [{ name: 'plain.pdf', mimeType: 'application/pdf', buffer: await makePdf([[300, 400]]) }]);
  await expect(page.getByText('This PDF has no fillable fields.')).toBeVisible();
  await expect(page.getByTestId('run')).toBeDisabled();
});

test('answers the form font cannot draw get a clear message', async ({ page }) => {
  await page.goto('/pdf?action=fill-form');
  await addFiles(page, [await formFile()]);
  await page.getByLabel('Full name').fill('你好');
  await page.getByLabel('agree').check();
  await page.getByTestId('run').click();
  await expect(page.getByRole('alert')).toContainText("characters this form's font can't show");
  // The failed run leaves every answer where it was, ready to fix.
  await expect(page.getByLabel('Full name')).toHaveValue('你好');
  await expect(page.getByLabel('agree')).toBeChecked();
  await page.getByLabel('Full name').fill('Ni Hao');
  await page.getByTestId('run').click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download apply \(filled\)\.pdf/i }).click());
  const form = (await PDFDocument.load(bytes)).getForm();
  expect(form.getTextField('name').getText()).toBe('Ni Hao');
  expect(form.getCheckBox('agree').isChecked()).toBe(true);
});

test('the run button names the job', async ({ page }) => {
  await page.goto('/pdf?action=fill-form');
  await addFiles(page, [await formFile()]);
  await expect(page.getByTestId('run')).toHaveText('Save filled form');
});
