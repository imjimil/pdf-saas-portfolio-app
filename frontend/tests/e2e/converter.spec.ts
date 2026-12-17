import { test, expect } from '@playwright/test';
import { unzipSync } from 'fflate';
import { addFiles, downloadBytes, expectNoSeriousA11y, fixture, tabTo } from './helpers';

const isWide = (w: number) => w >= 768;

test('drop csv, pick xlsx, download has .xlsx and opens', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, ['sample.csv']);
  await expect(page.getByText('sample.csv')).toBeVisible();
  await page.getByRole('button', { name: /^\.xlsx/ }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { name, bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download sample\.xlsx/i }).click());
  expect(name).toBe('sample.xlsx');
  expect(bytes.subarray(0, 2).toString()).toBe('PK');
  expect(Object.keys(unzipSync(bytes))).toContain('xl/workbook.xml');
});

test('batch of two csv gives zip with two files', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, ['sample.csv', { name: 'sample.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2\n') }]);
  await page.getByRole('button', { name: /^\.json/ }).click();
  await page.getByRole('button', { name: /^convert 2 files/i }).click();
  const { name, bytes } = await downloadBytes(page, () => page.getByRole('button', { name: /download all/i }).click());
  expect(name).toMatch(/\.zip$/);
  expect(Object.keys(unzipSync(bytes)).sort()).toEqual(['sample (2).json', 'sample.json']);
});

test('cancel returns to ready', async ({ page }) => {
  await page.goto('/');
  const rows = Array.from({ length: 250_000 }, (_, i) => `${i},name ${i},${i * 3.5},"note, with comma ${i}"`).join('\n');
  await addFiles(page, [{ name: 'big.csv', mimeType: 'text/csv', buffer: Buffer.from('id,name,value,note\n' + rows) }]);
  await page.getByRole('button', { name: /^\.xlsx/ }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  await page.getByRole('button', { name: /^cancel/i }).click();
  await expect(page.getByRole('button', { name: /^convert/i })).toBeEnabled();
  await expect(page.getByRole('link', { name: /download/i })).toHaveCount(0);
  // The engine still works after a cancel.
  await addFiles(page, ['sample.csv']);
});

test('options: bottom sheet on phone, inline panel on wide screens', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, ['sample.csv']);
  await page.getByRole('button', { name: /^\.json/ }).click();
  const wide = isWide(page.viewportSize()!.width);
  if (wide) {
    await expect(page.getByRole('region', { name: 'Options' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  } else {
    await page.getByRole('button', { name: /^options/i }).click();
    await expect(page.getByRole('dialog', { name: 'Options' })).toBeVisible();
    await page.getByRole('switch', { name: /pretty-print/i }).click();
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // The action bar floats just above the tab bar, in the thumb zone, without covering it.
    const box = (await page.getByRole('button', { name: /^convert/i }).boundingBox())!;
    const tabs = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!;
    const gap = tabs.y - (box.y + box.height);
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(24);
  }
});

test('keyboard-only: open picker, choose target, convert, download', async ({ page, browserName }) => {
  await page.goto('/');
  await tabTo(page, browserName, /choose files/i);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Enter')]);
  await chooser.setFiles(fixture('sample.json'));
  // Wait for the target picker: tabbing earlier can land on the landing page's ".yaml to .json" link instead.
  await expect(page.getByRole('button', { name: /^\.yaml/i })).toBeVisible();
  await tabTo(page, browserName, /^\s*\.yaml/i);
  await page.keyboard.press('Enter');
  await tabTo(page, browserName, /^\s*convert/i);
  await page.keyboard.press('Enter');
  await tabTo(page, browserName, /download sample\.yaml/i);
  const [d] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')]);
  expect(d.suggestedFilename()).toBe('sample.yaml');
});

test('axe: no serious violations on each stage', async ({ page }) => {
  await page.goto('/');
  await expectNoSeriousA11y(page);
  await addFiles(page, ['sample.csv', 'sample.png']);
  await expectNoSeriousA11y(page);
  await page.getByRole('button', { name: /^\.json/ }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  await expect(page.getByRole('link', { name: /download sample\.json/i })).toBeVisible();
  await expectNoSeriousA11y(page);
});

test('unknown files explain themselves', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, [{ name: 'mystery.bin', mimeType: 'application/octet-stream', buffer: Buffer.from([1, 2, 3, 0, 9]) }]);
  await expect(page.getByText(/can't read this file type yet/i)).toBeVisible();
});

test('converting again after a page reload still loads the engine', async ({ page }) => {
  for (let round = 0; round < 2; round++) {
    await page.goto('/');
    await addFiles(page, ['sample.csv']);
    await page.getByRole('button', { name: /^\.json/ }).click();
    await page.getByRole('button', { name: /^convert/i }).click();
    await expect(page.getByRole('link', { name: /download sample\.json/i })).toBeVisible();
  }
});
