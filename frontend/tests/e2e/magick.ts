import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeImageMagick, ImageMagick, MagickColor } from '@imagemagick/magick-wasm';

const require = createRequire(import.meta.url);

/** Loads ImageMagick in the test process; call from `test.beforeAll`. */
export const initMagick = () => initializeImageMagick(readFileSync(require.resolve('@imagemagick/magick-wasm/magick.wasm')));

export const inspect = (bytes: Uint8Array) =>
  ImageMagick.read(bytes, (img) => ({ format: img.format, width: img.width, height: img.height, gps: img.getAttribute('exif:GPSLatitude'), opaque: img.isOpaque }));

/** A magick-made JPEG (no EXIF of its own) with an EXIF APP1 segment holding GPSLatitudeRef N and GPSLatitude 52/1 30/1 0/1. */
export function jpgWithGps(): Buffer {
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

/** Adds an EXIF orientation tag (1–8) to a JPEG that has none. */
export function withOrientation(src: Uint8Array, o: number): Uint8Array {
  const tiff = [0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, o, 0, 0, 0, 0, 0, 0, 0];
  const body = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const len = body.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, len >> 8, len & 0xff, ...body, ...src.subarray(2)]);
}

/** A flat grey PNG of any size, for limit tests. */
export async function bigPng(w: number, h: number): Promise<Buffer> {
  await initMagick();
  return ImageMagick.read(new MagickColor('#808080'), w, h, (img) => img.write('PNG', (d) => Buffer.from(d)));
}
