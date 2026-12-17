# AI image tools (remove background, upscale) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two image tools that run an AI model in the browser: **Remove background** (ISNet) and **Upscale** 2× / 4× (Real-ESRGAN). The first use asks before one download, which is then saved on the device for offline use.

**Architecture:** A new `ai` engine (`src/engines/ai`) runs in the worker like every other engine. It uses `onnxruntime-web/webgpu`: WebGPU when the browser has it, otherwise WebAssembly. The runtime's wasm file and both models are big, so they travel the same way as LibreOffice. `scripts/fetch-models.mjs` downloads the models (checking their sha256) into a git-ignored `models/` folder, and `scripts/copy-assets.mjs` gzips and splits them into `public/wasm/`, where `loadEngineFile` reads them from Cache Storage. Pixel work happens in pure functions in `tensor.ts`, which are unit-tested. Decoding and resizing use `createImageBitmap` and `OffscreenCanvas`, which work in workers. Actions declare the downloads they need, and the Converter asks once for everything missing.

**Tech Stack:** a new `onnxruntime-web` 1.31.1 (MIT). ISNet general-use weights (Apache-2.0) and Real-ESRGAN general-x4v3 (BSD-3).

**Spec:** `docs/superpowers/plans/2026-12-17-burrow-tools.md`
**Requires:** plans 1 and 2 merged.

## Global Constraints

- Paths are relative to `frontend/`.
- Models, with sizes and sha256, copied from the spec:

| Asset | URL | Bytes | sha256 |
| --- | --- | --- | --- |
| `isnet-general-use.onnx` | `https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx` | 178,648,008 | `60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a` |
| `realesrgan_general_x4v3.onnx` | `https://huggingface.co/EasyImageSharp/EasyImageSharp-models/resolve/main/realesrgan_general_x4v3.onnx` | 4,867,416 | `aaa2b465d2258bdcc30d51076bc358da00d1595d2fa05697979e782f97de325a` |

- The runtime file is `node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm`. The `onnxruntime-web/webgpu` import resolves to `dist/ort.webgpu.bundle.min.mjs`, which embeds its own loader script, so only this wasm file needs serving. Set it with `env.wasm.wasmBinary`, not `wasmPaths`.
- Download ids: `ai-runtime`, `ai-cutout`, `ai-upscale`. Storage stays in the existing `cocoon-engines-v1` cache.
- No image ever leaves the device. Model files are only fetched from the app's own origin (`/wasm/…`), never from GitHub or Hugging Face at runtime.
- Licences go in the README's Acknowledgements: onnxruntime-web (MIT), ISNet (Apache-2.0, Xuebin Qin et al.), Real-ESRGAN (BSD-3, Xintao Wang et al.).
- Commit messages: one plain line, **no `Co-Authored-By` trailer, no Claude attribution**.

## Review Focus

1. **A browser without WebGPU** (WebKit in CI, older phones). Expected: falls back to wasm and still works, only slower. The browser tests run on `webkit-iphone` in Task 4.
2. **A photo too big to upscale** (e.g. 3000 × 3000 at 4×, which would be 144 MP). Expected: before any work starts, `This image is too big to upscale 4×. Try 2×, or a smaller image.` Unit test for `checkUpscale` in Task 2, and a browser test in Task 4.
3. **"Not now" on the download prompt.** Expected: nothing runs, nothing downloads, and the files stay. Test in Task 3.
4. **A second AI tool after the first.** Expected: only the missing model is offered (e.g. 4.9 MB for upscale once the runtime is cached). The `confirmDownloads` total counts only uncached ids. Test in Task 3.
5. **Transparent PNG input to Upscale.** Expected: the transparency is kept. `mergeAlpha` unit test in Task 2.

---

### Task 1: Fetch and pack the models

**Files:**
- Create: `scripts/fetch-models.mjs`
- Modify: `scripts/copy-assets.mjs`, `package.json`, `.gitignore`, `../.github/workflows/ci.yml`

**Interfaces:**
- Produces:
  - `models/isnet-general-use.onnx` and `models/realesrgan_general_x4v3.onnx`, both checked.
  - `public/engines.json` gains `ai-runtime: { base: '/wasm/ai-runtime-1.31.1/', files: { 'ort.wasm': … } }`, `ai-cutout: { base: '/wasm/ai-cutout-1/', files: { 'model.onnx': … } }` and `ai-upscale: { base: '/wasm/ai-upscale-1/', files: { 'model.onnx': … } }`. The `-1` is the model revision: bump it if a model ever changes, so caches refresh.
- **`fetch-models.mjs`**:
  - A `MODELS` array of `{ file, url, bytes, sha256 }` with the table's values.
  - For each model: if the file exists and its sha256 matches, skip it. Otherwise `fetch(url, { redirect: 'follow' })`, write to `models/<file>.part`, check the size and sha256 (`node:crypto` `createHash('sha256')`), then rename into place.
  - A mismatch deletes the `.part` file and exits 1 with `<file>: sha256 mismatch (got …)`.
  - Log `models ready` at the end.
- **`copy-assets.mjs`**: generalise `engine(id, pkg, packed, copied)` into `engine(id, version, root, packed, copied)`, where `root` is the folder the `from` paths are under. The two existing calls pass `version('<pkg>')` and `` `node_modules/<pkg>` ``. Then add:

```js
engine('ai-runtime', version('onnxruntime-web'), 'node_modules/onnxruntime-web', [['dist/ort-wasm-simd-threaded.asyncify.wasm', 'ort.wasm']], []);
engine('ai-cutout', '1', 'models', [['isnet-general-use.onnx', 'model.onnx']], []);
engine('ai-upscale', '1', 'models', [['realesrgan_general_x4v3.onnx', 'model.onnx']], []);
```

  `copied` entries that start with `scripts/` keep their current special case.
- **`package.json`**:
  - `"predev"` and `"prebuild"` become `"node scripts/fetch-models.mjs && node scripts/copy-assets.mjs"`.
  - Add `"fetch-models": "node scripts/fetch-models.mjs"`.
  - `npm install onnxruntime-web@1.31.1`.
- **`.gitignore`** gains `models/`.
- **CI**: in every job that builds, add before `npm run build` / Playwright:

```yaml
      - name: Cache the AI models
        uses: actions/cache@v4
        with:
          path: frontend/models
          key: models-${{ hashFiles('frontend/scripts/fetch-models.mjs') }}
```

  Add `frontend/scripts/fetch-models.mjs` to the existing `engines-` cache key's `hashFiles` list.

- [ ] **Step 1: Write the scripts and the config changes.**

- [ ] **Step 2: Check the download and the check.**
  - Run: `rm -rf models && npm run fetch-models && npm run fetch-models`
  - Expected: the first run downloads two files and prints `models ready`; the second skips both and prints `models ready`.
  - Then temporarily change one `sha256` in the script, delete `models/realesrgan_general_x4v3.onnx`, and run again.
  - Expected: exit code 1 with `sha256 mismatch`, and no `.part` file left. Revert the change.

- [ ] **Step 3: Check the packing**

Run: `node scripts/copy-assets.mjs && node -e "const m=require('./public/engines.json');console.log(Object.keys(m).join(' '), m['ai-cutout'].files['model.onnx'].parts.length)"`
Expected: `office pandoc ai-runtime ai-cutout ai-upscale 5`. ISNet gzips to 163,907,211 bytes, which is 5 parts of 40 MB.

- [ ] **Step 4: Typecheck and unit tests still pass**

Run: `npm run typecheck && npx vitest run src`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts package.json package-lock.json .gitignore ../.github/workflows/ci.yml
git commit -m "Fetch the AI models with checksums and pack them like the other engines"
```

---

### Task 2: Pixel helpers (pure)

**Files:**
- Create: `src/engines/ai/tensor.ts`
- Test: `src/engines/ai/tensor.test.ts`

**Interfaces:**
- Produces:

```ts
export const CUTOUT_SIZE = 1024;
export const TILE = 192;   // core tile, input pixels
export const PAD = 16;     // context added on each side of a tile
/** RGBA (w*h*4) → Float32 CHW [3,h,w], rembg ISNet normalisation: v / max(all RGB values, 1e-6) − mean, mean = [0.485, 0.456, 0.406], std 1. */
export function cutoutInput(rgba: Uint8ClampedArray, w: number, h: number): Float32Array;
/** Model output (h*w floats) → white RGBA whose alpha is the min-max normalised mask (0–255), ready to resize with a canvas. */
export function maskToRgba(out: Float32Array, w: number, h: number): Uint8ClampedArray;
/** RGBA → Float32 CHW [3,h,w] in 0–1 (Real-ESRGAN input). */
export function rgbInput(rgba: Uint8ClampedArray, w: number, h: number): Float32Array;
/** Float32 CHW [3,h,w] 0–1 → opaque RGBA, clamped and rounded. */
export function rgbOutput(chw: Float32Array, w: number, h: number): Uint8ClampedArray;
/** Covers w×h with core tiles of TILE (the last ones smaller); each padded by PAD and clamped to the image. */
export function tiles(w: number, h: number, tile?: number, pad?: number): { x: number; y: number; w: number; h: number; px: number; py: number; pw: number; ph: number }[];
/** Copies the alpha of `alpha` (RGBA, same size) into `rgba` in place. Returns rgba. */
export function mergeAlpha(rgba: Uint8ClampedArray, alpha: Uint8ClampedArray): Uint8ClampedArray;
export function hasAlpha(rgba: Uint8ClampedArray): boolean;        // any alpha < 255
/** Throws ConvertError('too-large', `This image is too big to upscale ${s}×. Try 2×, or a smaller image.`) when (w*s)*(h*s) > MAX_PIXELS. */
export function checkUpscale(w: number, h: number, s: 2 | 4): void;
```

- [ ] **Step 1: Write the failing tests** `src/engines/ai/tensor.test.ts`:

```ts
// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { cutoutInput, maskToRgba, rgbInput, rgbOutput, tiles, mergeAlpha, hasAlpha, checkUpscale } from './tensor';

const px = (...rgba: number[]) => new Uint8ClampedArray(rgba);

describe('tensors', () => {
  it('cutoutInput divides by the max value and subtracts the mean, channel-first', () => {
    const t = cutoutInput(px(200, 100, 0, 255, 0, 0, 0, 255), 2, 1); // max is 200
    expect([...t].map((v) => +v.toFixed(4))).toEqual([1 - 0.485, -0.485, 0.5 - 0.456, -0.456, -0.406, -0.406]);
  });
  it('maskToRgba normalises min..max to 0..255', () => {
    expect([...maskToRgba(new Float32Array([0.2, 0.6, 1.0]), 3, 1)]).toEqual([255, 255, 255, 0, 255, 255, 255, 128, 255, 255, 255, 255]);
  });
  it('rgb round trip clamps and rounds', () => {
    const t = rgbInput(px(255, 0, 51, 255), 1, 1);
    expect([...t]).toEqual([1, 0, 0.2]);
    expect([...rgbOutput(new Float32Array([1.2, -0.1, 0.2]), 1, 1)]).toEqual([255, 0, 51, 255]);
  });
});

describe('tiles', () => {
  it('covers the image exactly once, with clamped padding', () => {
    const t = tiles(400, 200, 192, 16);
    expect(t.map(({ x, y, w, h }) => [x, y, w, h])).toEqual([[0, 0, 192, 192], [192, 0, 192, 192], [384, 0, 16, 192], [0, 192, 192, 8], [192, 192, 192, 8], [384, 192, 16, 8]]);
    expect(t[1]).toMatchObject({ px: 176, py: 0, pw: 224, ph: 200 });
    expect(t.reduce((n, r) => n + r.w * r.h, 0)).toBe(400 * 200);
  });
});

describe('alpha and limits', () => {
  it('mergeAlpha and hasAlpha', () => {
    expect([...mergeAlpha(px(1, 2, 3, 255), px(9, 9, 9, 40))]).toEqual([1, 2, 3, 40]);
    expect([hasAlpha(px(0, 0, 0, 255)), hasAlpha(px(0, 0, 0, 254))]).toEqual([false, true]);
  });
  it('checkUpscale refuses outputs over MAX_PIXELS', () => {
    expect(() => checkUpscale(2000, 2000, 2)).not.toThrow();   // 16,000,000 exactly
    expect(() => checkUpscale(3000, 3000, 4)).toThrow('This image is too big to upscale 4×. Try 2×, or a smaller image.');
  });
});
```

  For `tiles(400, 200)`: core tile 2 is `x 192, w 192` → `px = 192 − 16 = 176`, `pw = min(400, 192 + 192 + 16) − 176 = 224`; `py = max(0, 0 − 16) = 0`, `ph = min(200, 192 + 16) − 0 = 200`. The ESRGAN model takes any input size, so tiles are run at their padded size.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run src/engines/ai/tensor.test.ts`
Expected: FAIL, because the module doesn't exist yet.

- [ ] **Step 3: Implement `tensor.ts`.** Import `MAX_PIXELS` from `../../convert/canvas` and `ConvertError` from `../../convert/errors`.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run src/engines/ai/tensor.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/engines/ai/tensor.ts src/engines/ai/tensor.test.ts
git commit -m "Pixel helpers for the AI tools: normalising, tiling, alpha, size limit"
```

---

### Task 3: One prompt for all missing downloads

**Files:**
- Modify: `src/convert/pairs.ts` (the `Action` interface), `src/converter/Converter.tsx`, `src/converter/EngineDownload.tsx`
- Test: `tests/e2e/ai.spec.ts` (created here, extended in Task 4), `tests/e2e/office.spec.ts` (unchanged; it must still pass)

**Interfaces:**
- Produces:
  - `Action.downloads?: { ids: string[]; purpose: string }`: asset ids from `engines.json`, and the end of the sentence "…download to {purpose}".
  - In `Converter.tsx`:
    - `enginesFor` is replaced by `downloadsFor(g: Group): { ids: string[]; purpose: string }[]`. For a pair: `{ ids: [engine], purpose: 'convert Office files' }` for each engine in `DOWNLOADED`, and pandoc is unchanged (not in `DOWNLOADED`). For an action: `action.downloads ? [action.downloads] : []`.
    - `confirmDownloads()`:
      1. Collects all ids and drops cached ones (`isEngineCached`). If none are left, or `autoConfirmDownload()`, it returns true.
      2. Otherwise it adds up `engineDownloadMB(id)` over the missing ids. Each value is already a whole MB.
      3. Its `purpose` is the purposes of the groups that still need something, joined with `' and '`.
      4. It shows **one** dialog and returns the answer.
    - After a "Download" answer, it calls `cacheEngine(id, onBytes)` for every missing id that starts with `ai-`, with progress `Downloading {n} of {total} MB`. The office worker keeps fetching its own files as today.
  - `EngineDownload` props become `{ purpose: string; sizeMB: number; onConfirm; onCancel }`. The text is "Burrow needs a one-time {sizeMB} MB download to {purpose}. It's saved on this device, so next time it works offline." The `LABELS` map goes away. The low-memory line stays.

- [ ] **Step 1: Write the failing test** `tests/e2e/ai.spec.ts`. Task 4 adds the actions, so this test fails until then. Write it now, so Task 3's dialog behaviour is pinned:

```ts
import { test, expect, type Page } from '@playwright/test';
import { addFiles, downloadBytes } from './helpers';
import { inspect } from './magick';

test.describe.configure({ timeout: 240_000 });

const prompt = (page: Page) => page.getByRole('dialog', { name: /one-time download/i });

test('"Not now" runs nothing and downloads nothing', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/image?action=remove-background');
  await addFiles(page, ['photo.jpg']);
  await page.getByRole('button', { name: /^convert/i }).click();
  await expect(prompt(page)).toContainText('172 MB download to remove image backgrounds');
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(prompt(page)).toHaveCount(0);
  await expect(page.getByText('photo.jpg')).toBeVisible();
  expect(requests.filter((u) => u.includes('/wasm/ai-'))).toEqual([]);
});

test('after upscaling once, background removal only offers the cutout model', async ({ page }) => {
  await page.goto('/image?action=upscale');
  await addFiles(page, ['photo-small.png']);
  await page.getByRole('button', { name: /^convert/i }).click();
  await expect(prompt(page)).toContainText('13 MB'); // runtime 7.1 MB gzipped → 8, upscale model 4.5 MB → 5
  await prompt(page).getByRole('button', { name: /^download/i }).click();
  await expect(page.getByRole('link', { name: /download photo-small \(upscaled\)\.png/i })).toBeVisible({ timeout: 180_000 });
  await page.goto('/image?action=remove-background');
  await addFiles(page, ['photo.jpg']);
  await page.getByRole('button', { name: /^convert/i }).click();
  await expect(prompt(page)).toContainText('164 MB');
});
```

  `photo-small.png` is a new fixture: in `scripts/make-fixtures.mjs`, add a 64 × 48 PNG of `photo.jpg` resized (`magick` resize with `!`, the same style as the other image fixtures), then run `npm run fixtures`.
  Sizes (measured with gzip level 9): runtime 7,101,248 bytes, upscale model 4,536,257 bytes and ISNet about 163.9 MB, so the prompts show 13 MB for upscale on a fresh device, 172 MB for background removal on a fresh device, and 164 MB once the runtime is cached. `engineDownloadMB` already rounds each id up, so `confirmDownloads` adds those whole numbers.

- [ ] **Step 2: Implement the Converter and dialog changes.**

- [ ] **Step 3: Check that nothing else broke**

Run: `npm run typecheck && npx playwright test tests/e2e/office.spec.ts --project=office-chromium --workers=1`
Expected: PASS. The office prompt text now reads "…download to convert Office files.", and that test only matches `/one-time download/` and `/\d+ MB/`.

- [ ] **Step 4: Commit**

```bash
git add src tests/e2e/ai.spec.ts scripts/make-fixtures.mjs tests/fixtures/photo-small.png
git commit -m "Ask once for every missing download a run needs"
```

---

### Task 4: The AI engine and its two tools

**Files:**
- Create: `src/engines/ai/pairs.ts`, `src/engines/ai/index.ts`, `src/engines/ai/session.ts`
- Modify: `src/convert/types.ts` (`EngineId` gains `'ai'`), `src/pages/ToolGrid.tsx` (icons), `src/convert/pairs.test.ts`, `../README.md` (Acknowledgements)
- Test: `tests/e2e/ai.spec.ts`

**Interfaces:**
- Consumes: `tensor.ts` (Task 2), `Action.downloads` (Task 3), `loadEngineFile` (existing).
- Produces:
  - `pairs.ts` (data only, like every engine): `pairs: []` and two actions, both with `engine: 'ai', page: 'image', accepts: ['jpg', 'png', 'webp', 'avif', 'gif', 'bmp'], multiple: false, single: false, maxMB: 50`:
    - `{ id: 'remove-background', label: 'Remove background', summary: 'Cut out the subject and make the background transparent.', downloads: { ids: ['ai-runtime', 'ai-cutout'], purpose: 'remove image backgrounds' } }`, no options. `output: { jpg: 'png', webp: 'png', avif: 'png', gif: 'png', bmp: 'png' }`, so every result is PNG.
    - `{ id: 'upscale', label: 'Upscale', summary: 'Make an image 2× or 4× bigger with sharp detail.', downloads: { ids: ['ai-runtime', 'ai-upscale'], purpose: 'upscale images' }, options: [{ key: 'scale', label: 'Make it', type: 'select', default: '2', choices: [{ value: '2', label: '2× bigger' }, { value: '4', label: '4× bigger' }] }] }`. `output: { avif: 'png', gif: 'png', bmp: 'png' }`. Plan 1's `actionOutput` keeps the input format for anything not in the map, so jpg, png and webp stay as they are.
    - `ACTIONS` is built in engine-folder order (`import.meta.glob` sorts its keys, and `ai` sorts before `image`), so the AI tools come **first**. Plan 2's `actionsFor('jpg')` expectation in `src/convert/pairs.test.ts` becomes `['remove-background', 'upscale', 'resize', 'crop', 'compress-image', 'strip-metadata', 'rotate']`. `actionsFor('heic')` is unchanged, because the AI tools don't accept HEIC.
  - `ACTION_ICONS['remove-background'] = Eraser`, `ACTION_ICONS.upscale = Sparkles`.
  - **`session.ts`**:
    - `export async function session(model: 'ai-cutout' | 'ai-upscale', onBytes: (n: number) => void): Promise<InferenceSession>`, cached per model in a module `Map`.
    - The first call sets `env.wasm.wasmBinary = new Uint8Array(await (await loadEngineFile('ai-runtime', 'ort.wasm', onBytes)).arrayBuffer())` and `env.wasm.numThreads = Math.min(4, navigator.hardwareConcurrency || 1)`.
    - Then `InferenceSession.create(new Uint8Array(await (await loadEngineFile(model, 'model.onnx', onBytes)).arrayBuffer()), { executionProviders: 'gpu' in navigator ? ['webgpu', 'wasm'] : ['wasm'], graphOptimizationLevel: 'all' })`.
    - Import from `'onnxruntime-web/webgpu'`.
    - A failure to create becomes `ConvertError('engine-load-failed')`.
  - **`index.ts`** `run(job, progress, signal)`, only for `job.kind === 'action'`. Per file:
    1. `bmp = await createImageBitmap(new Blob([bytes]))`. A failure throws `ConvertError('corrupt')`.
    2. **remove-background**:
       - Draw `bmp` into an `OffscreenCanvas(1024, 1024)` (stretched, `imageSmoothingQuality = 'high'`), call `cutoutInput`, then run `{ input_image: new Tensor('float32', t, [1, 3, 1024, 1024]) }`.
       - Take the **first** output (`session.outputNames[0]`), call `maskToRgba`, put it on a 1024² canvas, and draw that onto a `bmp.width × bmp.height` canvas with high-quality smoothing.
       - Get the RGBA of the original at full size and call `mergeAlpha(original, resizedMask)`. The mask's alpha is the cut-out.
       - Output `convertToBlob({ type: 'image/png' })` as `` `${base} (no background).png` ``.
    3. **upscale** (`s = Number(o.scale)`):
       - Call `checkUpscale(w, h, s)` first, then make an output `OffscreenCanvas(w*s, h*s)`.
       - For each tile from `tiles(w, h)`: get the padded region's RGBA, call `rgbInput`, then run `{ input: new Tensor('float32', t, [1, 3, ph, pw]) }`.
       - Call `rgbOutput` on `output` at `4·pw × 4·ph`, put it on a tile canvas, and draw the core part `(4(x−px), 4(y−py), 4w, 4h)` onto the output at `(x·s, y·s, w·s, h·s)`.
       - Report `progress(i / n, `Tile ${i} of ${n}`)` and check `signal.aborted` between tiles.
       - If `hasAlpha(original)`, draw the original onto a `w*s × h*s` canvas with high-quality smoothing and `mergeAlpha` its alpha in.
       - Output in the chosen format (jpg at quality 0.92) as `` `${base} (upscaled).${ext}` ``.
    4. Report download progress as `progress(0, `Loading the model… ${mb} MB`)` through `onBytes`.
    5. If `session.run` throws `RangeError`, or an error whose message includes `memory`, throw `ConvertError('out-of-memory')`.

- [ ] **Step 1: Add the tool tests** to `tests/e2e/ai.spec.ts`:

```ts
test('remove background makes the corners transparent and keeps the subject', async ({ page }) => {
  await page.goto('/image?action=remove-background');
  await addFiles(page, ['photo.jpg']);
  await page.getByRole('button', { name: /^convert/i }).click();
  await prompt(page).getByRole('button', { name: /^download/i }).click();
  const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download photo \(no background\)\.png/i }).click({ timeout: 180_000 }));
  const info = inspect(bytes);
  expect(info).toMatchObject({ width: 1600, height: 1200, format: 'PNG' });
  expect(info.opaque).toBe(false);
});

test('upscale 2× and 4×', async ({ page }) => {
  for (const [scale, size] of [['2', [128, 96]], ['4', [256, 192]]] as const) {
    await page.goto('/image?action=upscale');
    await addFiles(page, ['photo-small.png']);
    await page.getByLabel('Make it').selectOption(scale);
    await page.getByRole('button', { name: /^convert/i }).click();
    if (await prompt(page).isVisible()) await prompt(page).getByRole('button', { name: /^download/i }).click();
    const { bytes } = await downloadBytes(page, () => page.getByRole('link', { name: /download photo-small \(upscaled\)\.png/i }).click({ timeout: 180_000 }));
    expect(inspect(bytes)).toMatchObject({ width: size[0], height: size[1] });
  }
});

test('a huge image is refused at 4× with a clear message', async ({ page }) => {
  await page.goto('/image?action=upscale');
  await addFiles(page, [{ name: 'huge.png', mimeType: 'image/png', buffer: await bigPng(3000, 3000) }]);
  await page.getByLabel('Make it').selectOption('4');
  await page.getByRole('button', { name: /^convert/i }).click();
  if (await prompt(page).isVisible()) await prompt(page).getByRole('button', { name: /^download/i }).click();
  await expect(page.getByText('This image is too big to upscale 4×. Try 2×, or a smaller image.')).toBeVisible({ timeout: 180_000 });
});
```

  The helpers it needs from `tests/e2e/magick.ts`:
  - `inspect` must return `opaque: boolean` (magick-wasm's `img.isOpaque` getter). Add it if plan 2's `inspect` doesn't have it.
  - Add `bigPng(w, h): Promise<Buffer>`: `ImageMagick.read(new MagickColor('#808080'), w, h, (img) => img.write(MagickFormat.Png, (d) => Buffer.from(d)))`, after `initMagick()`.
  - On phones `Make it` is inside the Options sheet: call `openOptions(page)` from `./helpers` first when `isMobile`.

- [ ] **Step 2: Run them and see them fail**

Run: `npx playwright test tests/e2e/ai.spec.ts --project=chromium-desktop`
Expected: FAIL, because there's no Remove background or Upscale tool.

- [ ] **Step 3: Implement** `pairs.ts`, `session.ts` and `index.ts`, plus the type, icons, unit expectation and README acknowledgements.
  If the dev or preview build fails to load the runtime with an error about `import.meta.url` or a missing `.mjs`, add `optimizeDeps: { exclude: ['onnxruntime-web'] }` to `vite.config.ts`, as onnxruntime-web's docs advise for Vite, and re-run.

- [ ] **Step 4: Run the tests on desktop and the phone (wasm only)**

Run: `npm run typecheck && npx vitest run src && npx playwright test tests/e2e/ai.spec.ts --project=chromium-desktop --project=webkit-iphone --workers=1`
Expected: all PASS. WebKit has no WebGPU here, so the iPhone run proves the wasm fallback.

- [ ] **Step 5: Check the network rule by hand once**
  - Run: `npm run build && npm run preview`, open `http://localhost:4173/image?action=upscale` with DevTools → Network open, and upscale `tests/fixtures/photo-small.png`.
  - Expected: every request goes to `localhost:4173`. There's nothing to `github.com` or `huggingface.co`, and no `fetch` or XHR carries image data.

- [ ] **Step 6: Commit**

```bash
git add src tests ../README.md vite.config.ts
git commit -m "Remove backgrounds and upscale images with on-device AI"
```
