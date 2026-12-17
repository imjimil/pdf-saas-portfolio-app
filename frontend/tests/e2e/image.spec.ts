import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeImageMagick, ImageMagick, MagickColor, MagickFormat, MagickImage, MagickImageCollection } from '@imagemagick/magick-wasm';
import { PDFDocument } from '@cantoo/pdf-lib';
import { addFiles, downloadBytes, openOptions, pickTarget } from './helpers';

const require = createRequire(import.meta.url);
test.beforeAll(async () => initializeImageMagick(readFileSync(require.resolve('@imagemagick/magick-wasm/magick.wasm'))));

const inspect = (bytes: Uint8Array) =>
  ImageMagick.read(bytes, (img) => ({ format: img.format, width: img.width, height: img.height, gps: img.getAttribute('exif:GPSLatitude') }));

/** A magick-made JPEG (no EXIF of its own) with an EXIF APP1 segment holding GPSLatitudeRef N and GPSLatitude 52/1 30/1 0/1. */
function jpgWithGps(): Buffer {
  const t = Buffer.alloc(80);
  t.write('II', 0, 'latin1'); t.writeUInt16LE(42, 2); t.writeUInt32LE(8, 4);
  t.writeUInt16LE(1, 8); t.writeUInt16LE(0x8825, 10); t.writeUInt16LE(4, 12); t.writeUInt32LE(1, 14); t.writeUInt32LE(26, 18); t.writeUInt32LE(0, 22);
  t.writeUInt16LE(2, 26);
  t.writeUInt16LE(1, 28); t.writeUInt16LE(2, 30); t.writeUInt32LE(2, 32); t.write('N\0', 36, 'latin1');
  t.writeUInt16LE(2, 40); t.writeUInt16LE(5, 42); t.writeUInt32LE(3, 44); t.writeUInt32LE(56, 48);
  t.writeUInt32LE(0, 52);
  [52, 1, 30, 1, 0, 1].forEach((v, i) => t.writeUInt32LE(v, 56 + i * 4));
  const payload = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), t]);
  const seg = Buffer.alloc(4); seg.writeUInt16BE(0xffe1, 0); seg.writeUInt16BE(payload.length + 2, 2);
  const jpg = ImageMagick.read(new MagickColor('#6B2A63'), 64, 48, (img) => img.write('JPEG', (d) => Buffer.from(d)));
  return Buffer.concat([jpg.subarray(0, 2), seg, payload, jpg.subarray(2)]);
}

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
