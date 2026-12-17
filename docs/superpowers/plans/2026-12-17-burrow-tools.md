# Burrow tools: plan

Status: plan only, building starts 2026-12-17.
Rule for every feature: the file never leaves the device. No new network origins; any model or engine is
self-hosted under `/wasm/` and goes through the existing ask-first engine download (`EngineDownload`,
`convert/assets.ts`).

Picked: open with Burrow (4), image tools (3), sign (5), fill forms (6), redact (7), compare (8),
background removal + upscaling (13), plus **batch compression** for any mix of files.

## Order and why

| # | Phase | Size | Why here |
| --- | --- | --- | --- |
| 0 | Tools foundation | S | Everything below needs actions on engines other than PDF |
| 1 | Open with Burrow | XS | A few lines, immediate desktop win |
| 2 | Image tools | S | ImageMagick already resizes, strips metadata and sets quality |
| 3 | Compress anything (batch) | M | Most-asked; reuses 0 and 2 plus the existing PDF compress |
| 4 | Page canvas + Sign | M | Builds the page-placement UI that Redact reuses |
| 5 | Redact | M | Reuses the page canvas; security-critical, test hardest |
| 6 | Fill forms | S–M | pdf-lib forms API; independent |
| 7 | Compare | M | Read-only view; needs a small word diff |
| 8 | Background removal + upscaling | L | New runtime (onnxruntime-web), models, licences: last |

## Phase 0: tools foundation

- `convert/types.ts`: `Action.engine` becomes `EngineId` (today it is `'pdf'` only), and add
  `accepts: string[]` (format ids) so an action can say which files it works on. PDF actions get
  `accepts: ['pdf']`.
- `Converter.tsx` already resolves `action:<id>` targets; replace the hard-coded `runJob('pdf', …)` at
  line ~159 with `runJob(r.action.engine, …)`, and the `.pdf` output extension guess (line ~193) with
  the input's own extension for same-format actions.
- `TargetPicker` offers actions whose `accepts` includes the file's format.
- Information architecture: the "PDF tools" tab becomes **Tools** (`/tools`, sections PDF · Image ·
  Compress · AI), `/pdf` redirects there. **Open question for the owner:** keep 4 phone tabs
  (Convert, Tools, Formats, Privacy) or move Formats to the footer and add Compress as its own tab.
- Test: unit test that every action's `accepts` formats exist in `FORMATS`.

## Phase 1: Open with Burrow (desktop)

- `vite.config.ts` manifest: `file_handlers` with `action: '/'` and the accepted MIME types and
  extensions from `FORMATS`, generated rather than listed by hand.
- `Converter.tsx`: `window.launchQueue?.setConsumer(p => addFiles(await Promise.all(p.files.map(h => h.getFile()))))`
  next to the existing `takeSharedFiles()` call.
- Test: `offline.spec.ts` asserts the manifest has `file_handlers`; Chromium-only manual check of
  launching from Finder or Explorer (Playwright can't drive the OS).

## Phase 2: Image tools

Same-format actions on the image engine (`engines/image/pairs.ts` gets an `actions` export):

- **Resize**: longest side, or percent; never upscale (the existing `prepare` already only shrinks).
- **Compress**: quality slider for lossy formats, or "target size" (binary search on quality, max 6 tries).
- **Remove location and camera data**: explicit tool around the existing `stripPrivate`; shows what was
  found (GPS, camera, date) before and after, read from the EXIF profile.
- **Rotate / flip**.
- **Crop**: needs an interactive box; reuse the page canvas from phase 4, so crop ships with phase 4.
- `engines/image/index.ts`: handle `job.kind === 'action'` (today it throws `unsupported`).
- Tests: unit tests on fixtures (`tests/fixtures/sample.jpg` with GPS added by `make-fixtures.mjs`):
  output has no GPS, dimensions shrink, target size is met or reported as not reachable.

## Phase 3: Compress anything (batch)

One page, `/compress`: drop any mix of files, pick **Light / Balanced / Strong** (or a target size per
file), get a before/after table with the saving, and download each file or a single zip (`zipAll`).

| Input | How |
| --- | --- |
| JPG, PNG, WebP, AVIF, HEIC | Phase 2 compress; PNG goes through quantize and level 9 deflate |
| PDF | existing `compress` action |
| DOCX, PPTX, XLSX, ODT, ODP, ODS, EPUB | they are zips: unzip with `fflate`, recompress embedded images with ImageMagick, re-zip at max deflate. No LibreOffice needed |
| Anything else | offer "zip it" (deflate) and say honestly when it won't get smaller |

- A file that comes out bigger is kept as the original and marked "already small".
- Runs one queued job per file (the runner already queues per engine), so 200 files don't spawn 200
  workers. Progress is "File 37 of 200".
- Tests: an e2e test drops a mixed batch (JPG, PNG, PDF, DOCX) and asserts every output is ≤ its input
  and still opens (magic bytes, plus a docx that LibreOffice can open in the matrix test).

## Phase 4: Page canvas + Sign

- New `converter/PageCanvas.tsx`: renders one PDF page with the existing `renderPage` (PDF.js), with a
  page picker from `PageGrid`, and lets the user place, move and resize boxes. Coordinates are stored
  in PDF points, so the zoom level doesn't matter. Keyboard: arrow keys move, shift+arrow resizes.
- **Sign**: draw (pointer, smoothed), type (a few script-style fonts, self-hosted), or upload an image.
  Optional "remember my signature on this device" saves it to IndexedDB, and there's a clear way to
  delete it. Output is pdf-lib `embedPng` + `drawImage` at the placed boxes, plus an optional date stamp.
- State it plainly in the UI: this is a visual signature, not a certificate-based digital signature.
- Crop for images (phase 2) reuses `PageCanvas` with a single box.
- Tests: unit test that the output has an image XObject on the chosen page at the given rectangle; e2e
  places a typed signature with the keyboard only.

## Phase 5: Redact

Real redaction, not a black box drawn over text that is still underneath.

- Mark areas with `PageCanvas`, plus **find and redact**: search the text layer (`extractText`) for a
  word or a pattern (email, phone, card number, custom), and every match becomes a box.
- Output: every page with a redaction is rendered to an image with PDF.js at 200–300 dpi, the boxes are
  painted solid, and the page is replaced by that image. Untouched pages are copied as they are. The
  document's metadata, annotations, attachments and JavaScript are removed.
- Say so in the UI: redacted pages lose selectable text (they become images).
- Tests (the most important ones in this plan): after redaction, `extractText` on the output doesn't
  contain the secret string, and it isn't in the raw bytes either; pages without redactions keep their text.

## Phase 6: Fill forms

- pdf-lib `getForm()`: list text fields, checkboxes, radio groups and dropdowns as a normal form
  (reuse `OptionsForm` field styles), with a live preview from `PageCanvas`.
- "Flatten" toggle (on by default when sending to someone): `form.flatten()`.
- A PDF with no fields says so, and points to Sign for typing text anywhere (a text-box mode in
  `PageCanvas`). XFA forms are detected and refused with a clear message.
- Tests: fixture with each field type; values survive a reload; a flattened output has no fields left.

## Phase 7: Compare

- Two PDFs in, an on-screen result out (nothing to download by default; "Save report as PDF" is optional).
- **Text**: a word-level diff per page from `extractText` (a small Myers or LCS implementation, with a
  unit test), shown side by side with additions and deletions highlighted.
- **Visual**: render each pair of pages and highlight the pixels that differ, for scans and layout
  changes. Page counts that differ are aligned by best text match, not just by index.
- Tests: unit test for the diff; fixture pair with one changed word and one moved paragraph.

## Phase 8: Background removal + upscaling (on device)

- Runtime: `onnxruntime-web` with WebGPU, falling back to WASM (the page is already cross-origin
  isolated, so WASM threads work). Self-hosted `.wasm` and model files through the chunked engine
  download; the user is asked before downloading, and the size is shown.
- **To verify before building (not checked yet):** model licences have to allow redistribution with
  GPL-3.0 code, and download sizes have to be acceptable.
  - Background removal: candidates are BiRefNet (MIT), ISNet / U²-Net (Apache-2.0) and MODNet
    (Apache-2.0, portraits only). Avoid RMBG-1.4/2.0 (non-commercial licence).
  - Upscaling: Real-ESRGAN `realesr-general-x4v3` (BSD-3, small) for 2× and 4×.
- Large images are processed in overlapping tiles, so memory stays inside `MAX_PIXELS`.
- CSP: check whether onnxruntime needs `'wasm-unsafe-eval'` on the app page. If it does, run it in its
  own frame like LibreOffice (`office-host.html`) instead of loosening the app page's CSP.
- Tests: a small fixture through each model on the WASM backend in CI; output size is 2× or 4× and the
  mask has alpha.

## Not doing (and why)

- Phone to laptop transfer: it needs a signalling server, which breaks `connect-src 'self'`.
- Video and audio: not picked this round; ffmpeg.wasm would slot into phase 3's compress page later.
- Certificate-based digital signatures: they need user certificates and a trust chain; phase 4 is
  explicit about being a visual signature.

## Open questions for the owner

1. Phone tab bar: rename "PDF tools" to Tools and keep 4 tabs, or give Compress its own tab?
2. Sign: allow "remember my signature on this device" (saved locally), or never store it?
3. Phase 8: is a 40–200 MB one-time model download acceptable, given it's ask-first like Office?
