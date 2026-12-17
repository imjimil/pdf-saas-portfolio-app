import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ImageMagick, MagickColor, MagickFormat, MagickImage, MagickImageCollection } from '@imagemagick/magick-wasm';
import { PDFDocument } from '@cantoo/pdf-lib';
import { addFiles, downloadBytes, openOptions, pickTarget } from './helpers';
import { initMagick, inspect, jpgWithGps } from './magick';

test.beforeAll(initMagick);

test('heic to jpg produces valid jpeg (magic FF D8 FF)', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, ['sample.heic']);
  await page.getByRole('button', { name: /^\.jpg/ }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download sample\.jpg/i }).click());
  expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  expect(inspect(bytes).width).toBeGreaterThan(0);
});

test('stripMetadata removes GPS EXIF', async ({ page }) => {
  const src = jpgWithGps();
  expect(inspect(src).gps).toBeTruthy(); // fixture really carries GPS
  const convert = async (strip: boolean) => {
    await page.goto('/');
    await addFiles(page, [{ name: 'trip.jpg', mimeType: 'image/jpeg', buffer: src }]);
    await page.getByRole('button', { name: /^\.webp/ }).click();
    if (!strip) {
      const close = await openOptions(page);
      await page.getByRole('switch', { name: /remove private info/i }).click();
      await close();
    }
    await page.getByRole('button', { name: /^convert/i }).click();
    return (await downloadBytes(page, () => page.getByRole('link', { name: /download trip\.webp/i }).click())).bytes;
  };
  expect(inspect(await convert(true)).gps).toBeNull();
  expect(inspect(await convert(false)).gps).toBeTruthy(); // control: keeping metadata keeps it
});

test('maxSize 1080 bounds the long edge', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, ['photo.jpg']);
  await page.getByRole('button', { name: /^\.png/ }).click();
  const close = await openOptions(page);
  await page.getByLabel('Size').selectOption('1080');
  await close();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download photo\.png/i }).click());
  expect(inspect(bytes)).toMatchObject({ format: 'PNG', width: 1080, height: 810 });
});

test('svg to png renders at intrinsic size', async ({ page }) => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200"><rect width="320" height="200" fill="#3B1238"/><circle cx="160" cy="100" r="60" fill="#F4B23E"/></svg>';
  await page.goto('/');
  await addFiles(page, [{ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) }]);
  await page.getByRole('button', { name: /^\.png/ }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download logo\.png/i }).click());
  const info = inspect(bytes);
  expect(info).toMatchObject({ format: 'PNG', width: 320, height: 200 });
  const center = ImageMagick.read(bytes, (img) => img.getPixels((p) => [...p.getPixel(160, 100)]));
  expect(center.slice(0, 3)).toEqual([0xf4, 0xb2, 0x3e]);
});

test('png with transparency to jpg flattens onto white', async ({ page }) => {
  const png = ImageMagick.read(new MagickColor('none'), 40, 40, (img) => img.write('PNG', (d) => Buffer.from(d)));
  await page.goto('/');
  await addFiles(page, [{ name: 'clear.png', mimeType: 'image/png', buffer: png }]);
  await page.getByRole('button', { name: /^\.jpg/ }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download clear\.jpg/i }).click());
  const px = ImageMagick.read(bytes, (img) => img.getPixels((p) => [...p.getPixel(20, 20)]));
  for (const c of px.slice(0, 3)) expect(c).toBeGreaterThan(245);
});

test('heic photos combine into one pdf through png', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, ['sample.heic', { name: 'second.heic', mimeType: 'image/heic', buffer: readFileSync(new URL('../fixtures/sample.heic', import.meta.url)) }]);
  await page.getByRole('button', { name: /^\.pdf/ }).click();
  await page.getByRole('button', { name: /^convert 2 files/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download sample \+ 1 more\.pdf/i }).click());
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
});

/** A collection of solid frames written as one file (multi-page TIFF, multi-size ICO). */
function frames(format: MagickFormat, sizes: number[]): Buffer {
  return MagickImageCollection.use((c) => {
    for (const [i, n] of sizes.entries()) c.push(MagickImage.create(new MagickColor(['#3B1238', '#F4B23E', '#2E7D5B'][i % 3]), n, n));
    return c.write(format, (d) => Buffer.from(d));
  });
}

test('a 3-page TIFF becomes a 3-page PDF', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, [{ name: 'scan.tiff', mimeType: 'image/tiff', buffer: frames(MagickFormat.Tiff, [64, 64, 64]) }]);
  await page.getByRole('button', { name: /^\.pdf/ }).click();
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download scan\.pdf/i }).click());
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(3);
});

test('an icon converts from its largest size', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, [{ name: 'app.ico', mimeType: 'image/x-icon', buffer: frames(MagickFormat.Ico, [16, 64, 32]) }]);
  await pickTarget(page, 'png');
  await page.getByRole('button', { name: /^convert/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download app\.png/i }).click());
  expect(inspect(bytes).width).toBe(64);
});
