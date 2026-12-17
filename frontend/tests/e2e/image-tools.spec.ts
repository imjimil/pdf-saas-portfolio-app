import { test, expect } from '@playwright/test';
import { MagickColor, MagickImage, MagickImageCollection, MagickFormat } from '@imagemagick/magick-wasm';
import { addFiles, downloadBytes, openOptions } from './helpers';
import { initMagick, inspect } from './magick';

test.beforeAll(initMagick);

test('resize to 1080 keeps the aspect ratio and the name says so', async ({ page }) => {
  await page.goto('/image?action=resize');
  await addFiles(page, ['photo.jpg']);
  const close = await openOptions(page);
  await page.getByLabel('New size').selectOption('1080');
  await close();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download photo \(resized\)\.jpg/i }).click());
  expect(inspect(bytes)).toMatchObject({ format: 'JPEG', width: 1080, height: 810 });
});

test('rotate right 90° turns a landscape photo portrait', async ({ page }) => {
  await page.goto('/image?action=rotate');
  await addFiles(page, ['photo.jpg']);
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download photo \(rotated\)\.jpg/i }).click());
  expect(inspect(bytes)).toMatchObject({ width: 1200, height: 1600 });
});

test('resize keeps a GIF animated', async ({ page }) => {
  const gif = MagickImageCollection.use((c) => {
    for (const color of ['#3B1238', '#F4B23E', '#2E7D5B']) c.push(MagickImage.create(new MagickColor(color), 400, 300));
    return c.write(MagickFormat.Gif, (d) => Buffer.from(d));
  });
  await page.goto('/image?action=resize');
  await addFiles(page, [{ name: 'loop.gif', mimeType: 'image/gif', buffer: gif }]);
  const close = await openOptions(page);
  await page.getByLabel('New size').selectOption('50%');
  await close();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download loop \(resized\)\.gif/i }).click());
  const frames = MagickImageCollection.use((c) => (c.read(bytes), c.map((f) => [f.width, f.height])));
  expect(frames).toEqual([[200, 150], [200, 150], [200, 150]]);
});
