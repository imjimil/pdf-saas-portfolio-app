import { test, expect, type Page } from '@playwright/test';
import { addFiles } from './helpers';

test.describe.configure({ timeout: 240_000 });

const prompt = (page: Page) => page.getByRole('dialog', { name: /one-time download/i });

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
