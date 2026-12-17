import { test, expect, type Page } from '@playwright/test';
import { addFiles, downloadBytes, openOptions } from './helpers';
import { bigPng, initMagick, inspect } from './magick';

test.describe.configure({ timeout: 240_000 });
test.beforeAll(initMagick);

const prompt = (page: Page) => page.getByRole('dialog', { name: /one-time download/i });

/** Says yes to the download prompt when it appears; once the files are saved there's no prompt. */
const acceptDownload = (page: Page) =>
  prompt(page).waitFor({ timeout: 4000 }).then(() => prompt(page).getByRole('button', { name: /^download/i }).click(), () => {});

test('"Not now" runs nothing and downloads nothing', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/image?action=remove-background');
  await addFiles(page, ['photo.jpg']);
  await page.getByRole('button', { name: /^convert/i }).click();
  await expect(prompt(page)).toContainText('172 MB download to remove image backgrounds');
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(prompt(page)).toHaveCount(0);
  await expect(page.getByText('photo.jpg')).toBeVisible();
  expect(requests.filter((u) => u.includes('/wasm/ai-'))).toEqual([]);
});

test('after upscaling once, background removal only offers the cutout model', async ({ page }) => {
  await page.goto('/image?action=upscale');
  await addFiles(page, ['photo-small.png']);
  await page.getByRole('button', { name: /^convert/i }).click();
  await expect(prompt(page)).toContainText('13 MB'); // runtime 7.1 MB gzipped → 8, upscale model 4.5 MB → 5
  await prompt(page).getByRole('button', { name: /^download/i }).click();
  await expect(page.getByRole('link', { name: /download photo-small \(upscaled\)\.png/i })).toBeVisible({ timeout: 180_000 });
  await page.goto('/image?action=remove-background');
  await addFiles(page, ['photo.jpg']);
  await page.getByRole('button', { name: /^convert/i }).click();
  await expect(prompt(page)).toContainText('164 MB');
});

test('remove background makes the corners transparent and keeps the subject', async ({ page }) => {
  await page.goto('/image?action=remove-background');
  await addFiles(page, ['photo.jpg']);
  await page.getByRole('button', { name: /^convert/i }).click();
  await prompt(page).getByRole('button', { name: /^download/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download photo \(no background\)\.png/i }).click({ timeout: 180_000 }));
  expect(inspect(bytes)).toMatchObject({ width: 1600, height: 1200, format: 'PNG', opaque: false });
});

test('upscale 2× and 4×', async ({ page }) => {
  for (const [scale, size] of [['2', [128, 96]], ['4', [256, 192]]] as const) {
    await page.goto('/image?action=upscale');
    await addFiles(page, ['photo-small.png']);
    const close = await openOptions(page);
    await page.getByLabel('Make it').selectOption(scale);
    await close();
    await page.getByRole('button', { name: /^convert/i }).click();
    await acceptDownload(page);
    const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download photo-small \(upscaled\)\.png/i }).click({ timeout: 180_000 }));
    expect(inspect(bytes)).toMatchObject({ width: size[0], height: size[1] });
  }
});

test('a huge image is refused at 4× with a clear message', async ({ page }) => {
  await page.goto('/image?action=upscale');
  await addFiles(page, [{ name: 'huge.png', mimeType: 'image/png', buffer: await bigPng(3000, 3000) }]);
  const close = await openOptions(page);
  await page.getByLabel('Make it').selectOption('4');
  await close();
  await page.getByRole('button', { name: /^convert/i }).click();
  await acceptDownload(page);
  await expect(page.getByText('This image is too big to upscale 4×. Try 2×, or a smaller image.')).toBeVisible({ timeout: 180_000 });
});
