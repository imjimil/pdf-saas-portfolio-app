import { Tensor } from 'onnxruntime-web/webgpu';
import { MAX_PIXELS } from '../../convert/canvas';
import { ConvertError } from '../../convert/errors';
import type { Job, OutputFile, Progress } from '../../convert/types';
import { FORMATS } from '../../formats/formats';
import { actions } from './pairs';
import { session } from './session';
import { CUTOUT_SIZE, checkUpscale, cutoutInput, hasAlpha, isAnimatedGif, maskToRgba, mergeAlpha, multiplyAlpha, rgbInput, rgbOutput, tiles } from './tensor';

type Ctx = OffscreenCanvasRenderingContext2D;

const canvas = (w: number, h: number) => {
  const c = new OffscreenCanvas(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true }) as Ctx;
  ctx.imageSmoothingQuality = 'high';
  return { c, ctx };
};

/** Models fail in odd ways (numbers, strings); the ones that mean "too big for this device" get the standard message. */
const asConvertError = (e: unknown) =>
  e instanceof ConvertError ? e : e instanceof RangeError || /memory|alloc/i.test(String((e as Error)?.message ?? e)) ? new ConvertError('out-of-memory') : e;

async function decode(bytes: ArrayBuffer, name: string) {
  try {
    return await createImageBitmap(new Blob([bytes]));
  } catch {
    throw new ConvertError('corrupt', `${name} couldn't be read as an image. It may be damaged, or use a variant this browser can't open.`);
  }
}

/** Fits a 1024² model input, stretched (the model was trained that way), then multiplies the original's alpha by its mask. */
async function removeBackground(bmp: ImageBitmap, model: Awaited<ReturnType<typeof session>>): Promise<Blob> {
  const { width: w, height: h } = bmp;
  if (w * h > MAX_PIXELS) throw new ConvertError('too-large', 'This image is too big to cut out. Try a smaller image.');
  const small = canvas(CUTOUT_SIZE, CUTOUT_SIZE);
  small.ctx.drawImage(bmp, 0, 0, CUTOUT_SIZE, CUTOUT_SIZE);
  const input = new Tensor('float32', cutoutInput(small.ctx.getImageData(0, 0, CUTOUT_SIZE, CUTOUT_SIZE).data, CUTOUT_SIZE, CUTOUT_SIZE), [1, 3, CUTOUT_SIZE, CUTOUT_SIZE]);
  const out = await model.run({ [model.inputNames[0]]: input });
  const mask = out[model.outputNames[0]].data as Float32Array; // the first output is the finest mask

  const maskCanvas = canvas(CUTOUT_SIZE, CUTOUT_SIZE);
  maskCanvas.ctx.putImageData(new ImageData(maskToRgba(mask, CUTOUT_SIZE, CUTOUT_SIZE) as Uint8ClampedArray<ArrayBuffer>, CUTOUT_SIZE, CUTOUT_SIZE), 0, 0);
  const full = canvas(w, h);
  full.ctx.drawImage(maskCanvas.c, 0, 0, w, h);
  const alpha = full.ctx.getImageData(0, 0, w, h).data;
  full.ctx.clearRect(0, 0, w, h);
  full.ctx.drawImage(bmp, 0, 0);
  const rgba = full.ctx.getImageData(0, 0, w, h);
  multiplyAlpha(rgba.data, alpha); // a picture that was already partly transparent keeps its clear areas
  full.ctx.putImageData(rgba, 0, 0);
  return full.c.convertToBlob({ type: 'image/png' });
}

/** Runs the model on padded tiles (any size works) and keeps each tile's core, so memory stays small and seams don't show. */
async function upscale(bmp: ImageBitmap, scale: 2 | 4, model: Awaited<ReturnType<typeof session>>, to: string, progress: Progress): Promise<Blob> {
  const { width: w, height: h } = bmp;
  checkUpscale(w, h, scale);
  const src = canvas(w, h);
  src.ctx.drawImage(bmp, 0, 0);
  const out = canvas(w * scale, h * scale);
  const grid = tiles(w, h);
  for (const [i, t] of grid.entries()) {
    progress(i / grid.length, `Tile ${i + 1} of ${grid.length}`);
    const input = new Tensor('float32', rgbInput(src.ctx.getImageData(t.px, t.py, t.pw, t.ph).data, t.pw, t.ph), [1, 3, t.ph, t.pw]);
    const result = (await model.run({ [model.inputNames[0]]: input }))[model.outputNames[0]];
    const [ow, oh] = [result.dims[3], result.dims[2]]; // the model's own factor, 4×
    const tile = canvas(ow, oh);
    tile.ctx.putImageData(new ImageData(rgbOutput(result.data as Float32Array, ow, oh) as Uint8ClampedArray<ArrayBuffer>, ow, oh), 0, 0);
    const k = ow / t.pw;
    out.ctx.drawImage(tile.c, k * (t.x - t.px), k * (t.y - t.py), k * t.w, k * t.h, t.x * scale, t.y * scale, t.w * scale, t.h * scale);
  }
  const original = src.ctx.getImageData(0, 0, w, h).data;
  if (hasAlpha(original)) {
    // The model only sees colour, so lay the original's (smoothly scaled) transparency back over the result.
    const big = canvas(w * scale, h * scale);
    big.ctx.drawImage(bmp, 0, 0, w * scale, h * scale);
    const rgba = out.ctx.getImageData(0, 0, w * scale, h * scale);
    mergeAlpha(rgba.data, big.ctx.getImageData(0, 0, w * scale, h * scale).data);
    out.ctx.putImageData(rgba, 0, 0);
  }
  return out.c.convertToBlob({ type: FORMATS[to]?.mime ?? 'image/png', quality: 0.92 });
}

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const SUFFIX: Record<string, string> = { 'remove-background': 'no background', upscale: 'upscaled' };

export async function run(job: Job, progress: Progress): Promise<OutputFile[]> {
  const action = job.kind === 'action' ? actions.find((a) => a.id === job.action) : undefined;
  if (job.kind !== 'action' || !action) throw new ConvertError('unsupported');
  const out: OutputFile[] = [];
  const to = action.output?.[job.from] ?? job.from;
  let loaded = 0;
  for (const f of job.files) {
    try {
      const bmp = await decode(f.bytes, f.name);
      const scale = Number(job.options.scale) === 4 ? 4 : 2;
      if (action.id === 'upscale') checkUpscale(bmp.width, bmp.height, scale); // before the model loads
      const model = await session(action.id === 'upscale' ? 'ai-upscale' : 'ai-cutout', (n) => progress(0, `Loading the model… ${Math.round((loaded += n) / 1e6)} MB`));
      progress(0);
      const blob = action.id === 'upscale' ? await upscale(bmp, scale, model, to, progress) : await removeBackground(bmp, model);
      bmp.close();
      // A browser that can't write a format (WebKit and WebP) hands back PNG; name the file for what it really is.
      const ext = EXT[blob.type] ?? 'png';
      out.push({
        name: `${f.name.replace(/\.[^.]+$/, '') || 'image'} (${SUFFIX[action.id]}).${ext}`,
        mime: blob.type || 'image/png',
        bytes: await blob.arrayBuffer(),
        note: job.from === 'gif' && isAnimatedGif(new Uint8Array(f.bytes)) ? 'Only the first frame of the animation was kept' : undefined,
      });
    } catch (e) {
      throw asConvertError(e);
    }
  }
  progress(1);
  return out;
}
