import { initializeImageMagick, ImageMagick, MagickImageCollection, MagickColor, MagickGeometry, MagickReadSettings, AlphaAction, QuantizeSettings, MagickFormat, type IMagickImage } from '@imagemagick/magick-wasm';
import wasmUrl from '@imagemagick/magick-wasm/magick.wasm?url';
import { ConvertError } from '../../convert/errors';
import type { Job, Options, OutputFile, Progress } from '../../convert/types';
import { FORMATS } from '../../formats/formats';
import { EDIT_OUTPUT, LOSSY } from './pairs';
import type { Box } from '../../convert/placement';
import { recompressContainer } from './container';
import { parseSize, privateInfo, searchQuality } from './tools';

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

/** An image tool's change to each frame, applied after auto-orienting and before the shared strip/resize/format steps. */
type Edit = (img: IMagickImage) => void;

function prepare(img: IMagickImage, to: string, o: Options, edit?: Edit) {
  img.autoOrient(); // before stripping, or photos lose their rotation
  edit?.(img);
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
  // Tools that don't ask for a quality keep the one the file was read with.
  if (LOSSY.has(to)) img.quality = o.quality === undefined ? img.quality || 92 : Number(o.quality);
}

/** One output per input, except a multi-page TIFF going to a single-image format: one per page. */
function convertOne(bytes: Uint8Array, from: string, to: string, o: Options, edit?: Edit): Uint8Array[] {
  if ((ANIMATED.has(from) && ANIMATED.has(to)) || (from === 'tiff' && to === 'tiff')) {
    return [MagickImageCollection.use((frames) => {
      frames.read(bytes, new MagickReadSettings({ format: fmt(from, READ_AS) }));
      if (ANIMATED.has(from)) frames.coalesce();
      frames.forEach((f) => prepare(f, to, o, edit));
      return frames.write(fmt(to, WRITE_AS), (d) => d.slice());
    })];
  }
  if (from === 'tiff' || from === 'ico') {
    return MagickImageCollection.use((frames) => {
      frames.read(bytes, new MagickReadSettings({ format: fmt(from, READ_AS) }));
      // An icon holds the same picture at several sizes: use the largest.
      const pick = from === 'ico' ? [frames.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a))] : [...frames];
      return pick.map((img) => {
        prepare(img, to, o, edit);
        return img.write(fmt(to, WRITE_AS), (d) => d.slice());
      });
    });
  }
  return [ImageMagick.read(bytes, fmt(from, READ_AS), (img) => {
    prepare(img, to, o, edit);
    return img.write(fmt(to, WRITE_AS), (d) => d.slice());
  })];
}

type Done = { bytes: Uint8Array; note?: string };

const SUFFIX: Record<string, string> = { resize: 'resized', crop: 'cropped', 'compress-image': 'compressed', 'compress-office': 'compressed', 'strip-metadata': 'clean', rotate: 'rotated' };

const TURNS: Record<string, Edit> = {
  '90': (img) => img.rotate(90),
  '180': (img) => img.rotate(180),
  '270': (img) => img.rotate(270),
  'flip-h': (img) => img.flop(),
  'flip-v': (img) => img.flip(),
};

interface Level {
  quality: number;
  /** Longest side to shrink to; 0 keeps the size. */
  maxPx: number;
  /** Palette size for PNG; 0 keeps full colour. */
  colors: number;
}
const LEVELS: Record<string, Level> = {
  light: { quality: 90, maxPx: 0, colors: 0 },
  balanced: { quality: 75, maxPx: 2560, colors: 256 },
  strong: { quality: 60, maxPx: 1600, colors: 128 },
};

const sizeLabel = (kb: number) => (kb >= 1000 ? `${kb / 1000} MB` : `${kb} KB`);

/** Whether the file holds anything stripping would remove: EXIF, XMP, IPTC, comments. */
const carriesPrivate = (bytes: Uint8Array, from: string) =>
  ImageMagick.read(bytes, fmt(from, READ_AS), (img) => img.profileNames.some((n) => n !== 'icc' && n !== 'icm') || !!img.getAttribute('comment'));

function compressImage(bytes: Uint8Array, from: string, to: string, o: Options): Done {
  const level = LEVELS[String(o.level)] ?? LEVELS.balanced;
  const strip = o.stripMetadata !== false;
  const shrink: Edit = (img) => {
    if (level.maxPx && Math.max(img.width, img.height) > level.maxPx) {
      const g = new MagickGeometry(level.maxPx, level.maxPx);
      g.greater = true;
      img.resize(g);
    }
    if (to === 'png') {
      if (level.colors) img.quantize(Object.assign(new QuantizeSettings(), { colors: level.colors }));
      img.settings.setDefine(MagickFormat.Png, 'compression-level', 9);
    }
  };
  const encode = (quality: number, scale = 1) =>
    convertOne(bytes, from, to, { quality, stripMetadata: strip }, (img) => {
      shrink(img);
      if (scale < 1) img.resize(new MagickGeometry(Math.max(1, Math.round(img.width * scale)), Math.max(1, Math.round(img.height * scale))));
    })[0];

  let out = encode(level.quality);
  let note: string | undefined;
  const limitKB = Number(o.target);
  // A lossy WebP may be animated, and quality can't be searched per frame: leave those at their level.
  if (limitKB > 0 && LOSSY.has(to) && from !== 'webp' && out.length > limitKB * 1000) {
    const found = searchQuality((q, s) => encode(q, s).length, limitKB * 1000, level.quality);
    out = encode(found.quality, found.scale);
    if (!found.reached) note = `Couldn't get under ${sizeLabel(limitKB)}; this is the smallest it gets without ruining it`;
  }
  // Never hand back a bigger file, unless keeping the original would keep the private info the person asked to drop.
  if (to === from && out.length >= bytes.length && !(strip && carriesPrivate(bytes, from))) return { bytes, note: note ?? 'Already small, kept as is' };
  return { bytes: out, note };
}

/** Image tools: a conversion from a format to itself (HEIC to JPG) plus one edit. */
const TOOLS: Record<string, (bytes: Uint8Array, from: string, to: string, o: Options) => Done> = {
  resize: (bytes, from, to, o) => ({
    bytes: convertOne(bytes, from, to, o, (img) => {
      const size = parseSize(String(o.size), img.width, img.height);
      if (size) img.resize(new MagickGeometry(size.w, size.h));
    })[0],
  }),
  'compress-image': compressImage,
  'compress-office': (bytes, _from, _to, o) => {
    const opts = { level: o.level, target: 'none', stripMetadata: true };
    const out = recompressContainer(bytes, (data, ext) => compressImage(data, ext, ext, opts).bytes);
    return out.length >= bytes.length ? { bytes, note: 'Already small, kept as is' } : { bytes: out };
  },
  'strip-metadata': (bytes, from, to) => {
    const labels = ImageMagick.read(bytes, fmt(from, READ_AS), (img) => privateInfo((name) => img.getAttribute(name)));
    return { bytes: convertOne(bytes, from, to, { stripMetadata: true })[0], note: labels.length ? `Removed: ${labels.join(', ')}` : 'No private info found' };
  },
  crop: (bytes, from, to, o) => {
    const box = o.box as Box | undefined;
    if (!box) throw new ConvertError('unsupported', 'Choose the part to keep first.');
    return {
      bytes: convertOne(bytes, from, to, o, (img) => {
        // After autoOrient, so the fractions match what the browser showed.
        const x = Math.min(img.width - 1, Math.round(box.x * img.width));
        const y = Math.min(img.height - 1, Math.round(box.y * img.height));
        img.crop(new MagickGeometry(x, y, Math.max(1, Math.round(box.w * img.width)), Math.max(1, Math.round(box.h * img.height))));
        img.resetPage();
      })[0],
    };
  },
  rotate: (bytes, from, to, o) => {
    const turn = TURNS[String(o.turn)];
    if (!turn) throw new ConvertError('unsupported');
    return { bytes: convertOne(bytes, from, to, o, turn)[0] };
  },
};

/** The output file name and format for one input of a job. */
const outputName = (job: Job, name: string, to: string, page?: { n: number; of: number }) => {
  const base = name.replace(/\.[^.]+$/, '') || 'image';
  if (job.kind === 'action') return `${base} (${SUFFIX[job.action]}).${to}`;
  return page && page.of > 1 ? `${base}-page-${page.n}.${to}` : `${base}.${to}`;
};

export async function run(job: Job, progress: Progress): Promise<OutputFile[]> {
  const tool = job.kind === 'action' ? TOOLS[job.action] : undefined;
  if (job.kind === 'action' && !tool) throw new ConvertError('unsupported');
  await init();
  const { from, files, options } = job;
  const to = job.kind === 'convert' ? job.to : (EDIT_OUTPUT as Record<string, string>)[from] ?? from;
  const mime = FORMATS[to]?.mime ?? 'application/octet-stream';
  const out: OutputFile[] = [];
  for (const [i, f] of files.entries()) {
    let pages: Done[];
    try {
      const bytes = new Uint8Array(f.bytes);
      pages = tool ? [tool(bytes, from, to, options)] : convertOne(bytes, from, to, options).map((b) => ({ bytes: b }));
    } catch (e) {
      if (/memory|alloc/i.test(String((e as Error)?.message))) throw e;
      if (e instanceof ConvertError) throw e;
      throw new ConvertError('corrupt', `${f.name} couldn't be read as ${FORMATS[from]?.label ?? from}. It may be damaged, or use a variant Burrow can't open yet.`);
    }
    for (const [n, page] of pages.entries())
      out.push({ name: outputName(job, f.name, to, { n: n + 1, of: pages.length }), mime, bytes: page.bytes.buffer as ArrayBuffer, note: page.note });
    progress((i + 1) / files.length, files.length > 1 ? `Image ${i + 1} of ${files.length}` : undefined);
  }
  return out;
}
