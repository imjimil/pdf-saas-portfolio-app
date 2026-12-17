import { initializeImageMagick, ImageMagick, MagickImageCollection, MagickColor, MagickGeometry, MagickReadSettings, AlphaAction, type IMagickImage, type MagickFormat } from '@imagemagick/magick-wasm';
import wasmUrl from '@imagemagick/magick-wasm/magick.wasm?url';
import { ConvertError } from '../../convert/errors';
import type { Job, Options, OutputFile, Progress } from '../../convert/types';
import { FORMATS } from '../../formats/formats';
import { LOSSY } from './pairs';

let ready: Promise<void> | undefined;
const init = () => (ready ??= initializeImageMagick(new URL(wasmUrl, self.location.href)));

// SVG never gets here: convertPair renders it to PNG with the browser first (magick's MSVG is policy-blocked).
const READ_AS: Record<string, string> = { jpg: 'JPEG', ppm: 'PNM' };
const WRITE_AS: Record<string, string> = { jpg: 'JPEG' };
const fmt = (id: string, table: Record<string, string>) => (table[id] ?? id.toUpperCase()) as MagickFormat;
/** Targets without an alpha channel: transparent areas become white instead of black. */
const NO_ALPHA = new Set(['jpg', 'ppm', 'pcx', 'hdr']);
const ANIMATED = new Set(['gif', 'webp']);
const ICO_MAX = 256;

/** Drops EXIF, XMP, IPTC and comments (location, camera, dates) but keeps the colour profile. */
function stripPrivate(img: IMagickImage) {
  for (const name of [...img.profileNames]) if (name !== 'icc' && name !== 'icm') img.removeProfile(name);
  img.removeAttribute('comment');
  img.setArtifact('png:exclude-chunk', 'date,time');
}

function prepare(img: IMagickImage, to: string, o: Options) {
  img.autoOrient(); // before stripping, or photos lose their rotation
  if (o.stripMetadata !== false) stripPrivate(img);
  const limit = Math.min(o.maxSize && o.maxSize !== 'original' ? Number(o.maxSize) : Infinity, to === 'ico' ? ICO_MAX : Infinity);
  if (Number.isFinite(limit) && Math.max(img.width, img.height) > limit) {
    const g = new MagickGeometry(limit, limit);
    g.greater = true; // only ever shrink
    img.resize(g);
  }
  if (NO_ALPHA.has(to) && img.hasAlpha) {
    img.backgroundColor = new MagickColor('white');
    img.alpha(AlphaAction.Remove);
  }
  if (LOSSY.has(to)) img.quality = Number(o.quality ?? 85);
}

/** One output per input, except a multi-page TIFF going to a single-image format: one per page. */
function convertOne(bytes: Uint8Array, from: string, to: string, o: Options): Uint8Array[] {
  if ((ANIMATED.has(from) && ANIMATED.has(to)) || (from === 'tiff' && to === 'tiff')) {
    return [MagickImageCollection.use((frames) => {
      frames.read(bytes, new MagickReadSettings({ format: fmt(from, READ_AS) }));
      if (ANIMATED.has(from)) frames.coalesce();
      frames.forEach((f) => prepare(f, to, o));
      return frames.write(fmt(to, WRITE_AS), (d) => d.slice());
    })];
  }
  if (from === 'tiff' || from === 'ico') {
    return MagickImageCollection.use((frames) => {
      frames.read(bytes, new MagickReadSettings({ format: fmt(from, READ_AS) }));
      // An icon holds the same picture at several sizes: use the largest.
      const pick = from === 'ico' ? [frames.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a))] : [...frames];
      return pick.map((img) => {
        prepare(img, to, o);
        return img.write(fmt(to, WRITE_AS), (d) => d.slice());
      });
    });
  }
  return [ImageMagick.read(bytes, fmt(from, READ_AS), (img) => {
    prepare(img, to, o);
    return img.write(fmt(to, WRITE_AS), (d) => d.slice());
  })];
}

export async function run(job: Job, progress: Progress): Promise<OutputFile[]> {
  if (job.kind !== 'convert') throw new ConvertError('unsupported');
  await init();
  const { from, to, files, options } = job;
  const out: OutputFile[] = [];
  for (const [i, f] of files.entries()) {
    let pages: Uint8Array[];
    try {
      pages = convertOne(new Uint8Array(f.bytes), from, to, options);
    } catch (e) {
      if (/memory|alloc/i.test(String((e as Error)?.message))) throw e;
      throw new ConvertError('corrupt', `${f.name} couldn't be read as ${FORMATS[from]?.label ?? from}. It may be damaged, or use a variant Burrow can't open yet.`);
    }
    const base = f.name.replace(/\.[^.]+$/, '') || 'image';
    for (const [n, bytes] of pages.entries())
      out.push({ name: pages.length > 1 ? `${base}-page-${n + 1}.${to}` : `${base}.${to}`, mime: FORMATS[to]?.mime ?? 'application/octet-stream', bytes: bytes.buffer as ArrayBuffer });
    progress((i + 1) / files.length, files.length > 1 ? `Image ${i + 1} of ${files.length}` : undefined);
  }
  return out;
}
