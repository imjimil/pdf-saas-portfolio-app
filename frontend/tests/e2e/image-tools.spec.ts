import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ImageMagick, MagickColor, MagickImage, MagickImageCollection, MagickFormat } from '@imagemagick/magick-wasm';
import { addFiles, downloadBytes, openOptions } from './helpers';
import { initMagick, inspect, jpgWithGps } from './magick';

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

test('compress to under 100 KB gets there and says nothing else', async ({ page }) => {
  await page.goto('/image?action=compress-image');
  await addFiles(page, ['photo.jpg']); // 154 KB, 1600 × 1200
  const close = await openOptions(page);
  await page.getByLabel('Target size').selectOption('100');
  await close();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download photo \(compressed\)\.jpg/i }).click());
  expect(bytes.length).toBeLessThanOrEqual(100_000);
  expect(inspect(bytes).format).toBe('JPEG');
});

test('compress never returns a bigger file', async ({ page }) => {
  // Already saved at quality 30, with no private info (photo.jpg's EXIF would make Compress re-encode it): re-encoding at Light (quality 90) can only grow it.
  const small = ImageMagick.read(readFileSync(new URL('../fixtures/photo.jpg', import.meta.url)), (img) => (img.removeProfile('exif'), (img.quality = 30), img.write(MagickFormat.Jpeg, (d) => Buffer.from(d))));
  await page.goto('/image?action=compress-image');
  await addFiles(page, [{ name: 'small.jpg', mimeType: 'image/jpeg', buffer: small }]);
  const close = await openOptions(page);
  await page.getByLabel('Compression').selectOption('light');
  await close();
  await page.getByRole('button', { name: /^convert/i }).click();
  await expect(page.getByText(/Already small, kept as is/)).toBeVisible();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download small \(compressed\)\.jpg/i }).click());
  expect(Buffer.compare(bytes, small)).toBe(0);
});

test('compress still removes private info when the re-encode would be bigger', async ({ page }) => {
  // A tiny JPEG with GPS: re-encoding grows it, but handing back the original would keep the location.
  await page.goto('/image?action=compress-image');
  await addFiles(page, [{ name: 'trip.jpg', mimeType: 'image/jpeg', buffer: jpgWithGps() }]);
  const close = await openOptions(page);
  await page.getByLabel('Compression').selectOption('light');
  await close();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download trip \(compressed\)\.jpg/i }).click());
  expect(inspect(bytes).gps).toBeNull();
});

test('HEIC compresses to JPG', async ({ page }) => {
  await page.goto('/image?action=compress-image');
  await addFiles(page, ['sample.heic']);
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download sample \(compressed\)\.jpg/i }).click());
  expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
});

test('remove private info drops GPS and says what it removed', async ({ page }) => {
  await page.goto('/image?action=strip-metadata');
  await addFiles(page, [{ name: 'trip.jpg', mimeType: 'image/jpeg', buffer: jpgWithGps() }]);
  await page.getByRole('button', { name: /^convert/i }).click();
  await expect(page.getByText('Removed: location')).toBeVisible();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download trip \(clean\)\.jpg/i }).click());
  expect(inspect(bytes).gps).toBeNull();
});
