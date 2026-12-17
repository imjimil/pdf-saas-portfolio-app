import type { Action, Pair } from '../../convert/types';

// Data only, like every engine's pairs.ts. These tools aren't conversions, so there are no pairs.
export const pairs: Pair[] = [];

const common = {
  engine: 'ai', page: 'image', multiple: false, single: false, maxMB: 50,
  accepts: ['jpg', 'png', 'webp', 'avif', 'gif', 'bmp'],
} as const satisfies Partial<Action>;

export const actions: Action[] = [
  {
    ...common, id: 'remove-background', cta: 'Remove background', label: 'Remove background', summary: 'Cut out the subject and make the background transparent.',
    output: { jpg: 'png', webp: 'png', avif: 'png', gif: 'png', bmp: 'png' }, // transparency needs PNG
    downloads: { ids: ['ai-runtime', 'ai-cutout'], purpose: 'remove image backgrounds' },
  },
  {
    ...common, id: 'upscale', cta: 'Upscale', label: 'Upscale', summary: 'Make an image 2× or 4× bigger with sharp detail.',
    output: { avif: 'png', gif: 'png', bmp: 'png' },
    downloads: { ids: ['ai-runtime', 'ai-upscale'], purpose: 'upscale images' },
    options: [{ key: 'scale', label: 'Make it', type: 'select', default: '2', choices: [{ value: '2', label: '2× bigger' }, { value: '4', label: '4× bigger' }] }],
  },
];
