# Spike results (Task 1) — 2026-12-16

Run: Vite 8 preview with COOP/COEP, Playwright Chromium + WebKit 27.2 (desktop). Both `crossOriginIsolated === true`.

## Office engine — chosen: `@matbee/libreoffice-converter@2.7.2` (MPL-2.0), self-hosted

| | Chromium | WebKit |
|---|---|---|
| init (load + boot) | 4.4 s | 4.8 s |
| docx → pdf (table, unicode) | 385 ms, 1 page | 197 ms, 1 page |
| xlsx → pdf | 131 ms | 75 ms |
| pptx (3 slides) → pdf | 187 ms, 3 pages | 96 ms, 3 pages |
| docx → odt | ok | ok |

Assets (`wasm/`): soffice.wasm 147 MB raw / 48.5 MB gzip / 38.8 MB brotli; soffice.data 99.7 MB raw / 28.4 MB gzip / 17.9 MB brotli.
Total transfer ≈ 57 MB brotli, ≈ 77 MB gzip. Largest single file 147 MB raw.
Browser API: `new WorkerBrowserConverter({ ...createWasmPaths(base), browserWorkerJs })`, `initialize()`, `convert(bytes, { outputFormat, password? }, filename)` → `{ data, mimeType, filename }`.
Inputs: doc docx xls xlsx ppt pptx odt ods odp odg rtf txt html csv xml epub pdf. Outputs: pdf docx doc odt rtf txt html xlsx xls ods csv pptx ppt odp png jpg svg.
ZetaOffice fallback not needed. Not tested: real phones (no device here) — mobile probe + "works best on a computer" note stays.

## Image engine — `@imagemagick/magick-wasm@0.0.47`, use `dist/x86/magick.wasm` (wasm32; x64 is memory64)

Delegates: bzlib freetype heic jng jp2 jpeg jxl lcms lqr openexr png raw tiff webp xml zlib zstd.
- Read+write (relevant): jpg png webp avif jxl gif apng tiff bmp ico tga psd qoi jp2 exr hdr dds pcx ppm/pgm/pbm sgi svg (internal msvg renderer, basic).
- Read only: heic/heif, RAW (arw cr2 cr3 crw dng nef nrw orf raf rw2 pef srw x3f erf kdc), xcf, cur.
- Not available: video/pdf rasterising (no ghostscript) — PDF stays with pdf.js.
