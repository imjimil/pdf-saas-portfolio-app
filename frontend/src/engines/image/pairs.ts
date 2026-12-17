import type { OptionField, Pair } from '../../convert/types';

/** From the spike: what magick-wasm reads and writes. */
export const READ = ['jpg', 'png', 'webp', 'avif', 'heic', 'jxl', 'gif', 'tiff', 'bmp', 'ico', 'tga', 'psd', 'qoi', 'jp2', 'exr', 'hdr', 'dds', 'pcx', 'ppm', 'xcf', 'svg',
  'dng', 'cr2', 'cr3', 'nef', 'arw', 'orf', 'raf', 'rw2', 'pef', 'srw'];
export const WRITE = ['jpg', 'png', 'webp', 'avif', 'jxl', 'gif', 'tiff', 'bmp', 'ico', 'tga', 'psd', 'qoi', 'jp2', 'exr', 'hdr', 'dds', 'pcx', 'ppm'];
export const LOSSY = new Set(['jpg', 'webp', 'avif', 'jxl', 'jp2']);
const POPULAR = new Set(['heic>jpg', 'png>jpg', 'jpg>png', 'webp>jpg', 'jpg>webp', 'avif>jpg', 'png>webp', 'svg>png']);
const RAW = new Set(['dng', 'cr2', 'cr3', 'nef', 'arw', 'orf', 'raf', 'rw2', 'pef', 'srw']);
const MAX = 80;

const quality: OptionField = { key: 'quality', label: 'Quality', type: 'range', default: 85, min: 1, max: 100 };
const maxSize: OptionField = {
  key: 'maxSize', label: 'Size', type: 'select', default: 'original',
  choices: [
    { value: 'original', label: 'Original size' },
    { value: '4096', label: 'Up to 4096 px' },
    { value: '2048', label: 'Up to 2048 px' },
    { value: '1080', label: 'Up to 1080 px' },
    { value: '512', label: 'Up to 512 px' },
  ],
};
const strip: OptionField = { key: 'stripMetadata', label: 'Remove private info', type: 'toggle', default: true, help: 'Removes location, camera and date info.' };

const note = (from: string, to: string) =>
  [
    RAW.has(from) && 'RAW files are developed with neutral default settings.',
    to === 'ico' && 'Icons are resized to fit 256 × 256.',
    (from === 'gif' || from === 'webp') && to !== 'gif' && to !== 'webp' && 'Animated images keep their first frame.',
    from === 'tiff' && to !== 'tiff' && 'Multi-page TIFFs become one image per page.',
    from === 'svg' && 'Drawn at its own size. Linked images and web fonts are not loaded.',
    `Up to ${MAX} MB per image.`,
  ].filter(Boolean).join(' ');

export const pairs: Pair[] = READ.flatMap((from) =>
  WRITE.filter((to) => to !== from).map((to): Pair => ({
    from, to, engine: 'image', maxMB: MAX,
    popular: POPULAR.has(`${from}>${to}`) || undefined,
    options: LOSSY.has(to) ? [quality, maxSize, strip] : [maxSize, strip],
    note: note(from, to),
  })),
);

/**
 * Every other image becomes a PDF through JPG or PNG; PDF pages become any image through PNG.
 * Camera photos go through JPG: as PNG, ten iPhone photos make a 200 MB PDF. Formats that may be transparent keep PNG.
 */
const PHOTO = new Set(['heic', 'avif', 'jxl', 'jp2', ...RAW]);
const toPdf = READ.filter((f) => f !== 'jpg' && f !== 'png');
pairs.push(
  ...toPdf.map((from): Pair => ({ from, to: 'pdf', engine: 'pdf', via: PHOTO.has(from) ? 'jpg' : 'png', batch: true, maxMB: MAX })),
  ...WRITE.filter((to) => to !== 'jpg' && to !== 'png').map((to): Pair => ({ from: 'pdf', to, engine: 'image', via: 'png', maxMB: 200, note: 'Each page becomes its own image.' })),
);
