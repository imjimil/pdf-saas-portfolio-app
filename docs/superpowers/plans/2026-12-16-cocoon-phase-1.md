# Cocoon Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the server-backed Mypdftools app with Cocoon: a static, fully in-browser converter with one master flow, the new brand, and the pdf, image, data, docs and office engines.

**Architecture:** A Vite + React 19 static SPA in `frontend/`. A format registry and a pair registry drive detection, UI, routes and tests. Each engine runs in its own long-lived module Web Worker behind one message protocol; the main thread only orchestrates and renders. No backend.

**Tech Stack:** Vite 8, React 19, react-router 8, TypeScript, Tailwind v4 (`@tailwindcss/vite`), motion, lucide-react, sonner, vite-plugin-pwa, Vitest, Playwright (+ @axe-core/playwright). Engines: @cantoo/pdf-lib, pdfjs-dist, @imagemagick/magick-wasm, pandoc-wasm, SheetJS, papaparse, js-yaml, smol-toml, fast-xml-parser, fflate, file-type, LibreOffice WASM (spike picks package).

**Spec:** `docs/superpowers/specs/2026-12-16-cocoon-redesign-design.md`

## Global Constraints

- No file byte leaves the device. No backend, cookies, analytics or third-party scripts.
- Headers on every response: `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`, plus a CSP whose `connect-src` is `'self'` and only named engine CDNs.
- Fonts self-hosted via `@fontsource-variable/bricolage-grotesque` (display) and `@fontsource-variable/atkinson-hyperlegible-next` (body). No Google Fonts.
- Palette tokens exactly as the spec table (silk, mulberry, mulberry-600, thread, marigold, leaf, ember; light and dark values). Text pairs ≥ 4.5:1.
- No monospace labels, no all-caps eyebrows, no "→" appended to buttons. Extensions shown lowercase with dot (`.heic`).
- Touch targets ≥ 44×44 px; `prefers-reduced-motion` replaces the cocoon animation with a plain bar.
- Every pair in the registry must pass the browser matrix test; there is no "untested" flag.
- Repo license GPL-3.0-or-later. No AGPL dependencies.
- No `Co-Authored-By` or Claude attribution in commits.
- Breakpoints: phone < 768px (single column, bottom sheet), tablet/desktop ≥ 768px (two columns, side panel).

## Review Focus

- A phone user drops a 400 MB file → they get a "too large for this device" message with the limit before any engine loads, never a crashed tab. (Task 4 test `rejects files over pair maxMB`.)
- An iPhone photo named `.jpg` that is really HEIC, or a PNG renamed `.pdf` → detected by magic bytes, not extension. (Task 3 tests.)
- A password-protected PDF sent to any PDF pair or action → password prompt, then success; wrong password → "That password didn't work". (Task 8 tests.)
- A mixed batch (2 PDFs + 3 JPGs) → files are grouped by format and each group gets its own targets; nothing is silently skipped. (Task 5 reducer test.)
- Two inputs named `scan.jpg` converted to PNG → outputs `scan.png` and `scan (2).png`, both in the ZIP. (Task 5 `uniqueName` test.)
- Cancel mid-conversion → worker terminated, no result, UI back to "ready", next run works. (Task 4 test.)

---

### Task 1: Spike — LibreOffice WASM and magick-wasm capability probe (throwaway)

**Files:**
- Create: `spikes/office/` (throwaway Vite page), `docs/superpowers/notes/spike-results.md`

- [ ] **Step 1:** In a scratch Vite app under `spikes/office/` with COOP/COEP dev headers, convert a small `.docx`, `.xlsx`, `.pptx` to PDF with `@matbee/libreoffice-converter/browser` (`WorkerBrowserConverter`, wasm self-hosted from `public/wasm/`). Record: transferred bytes (brotli), init time, conversion time, works in Chromium and WebKit (Playwright), result opens in pdf.js.
- [ ] **Step 2:** Only if Step 1 fails: repeat with `zetajs` + ZetaOffice CDN.
- [ ] **Step 3:** In the same page load `@imagemagick/magick-wasm`, log `Magick.supportedFormats` (name, supportsReading, supportsWriting) and `Magick.delegates`. Record which of heic, avif, jxl, dng/cr2/nef/arw, psd, tiff, ico, tga read/write.
- [ ] **Step 4:** Write `docs/superpowers/notes/spike-results.md` with the numbers, the office package chosen, the largest single asset size, and the image read/write lists. Delete `spikes/`. Commit the notes only.

Expected: notes file exists naming the office package and listing image formats. These lists are the inputs to Tasks 7 and 10.

---

### Task 2: Strip backend and accounts; new toolchain and shell boots

**Files:**
- Delete: `backend/`, `render.yaml`, `RENDER_DEPLOYMENT.md`, everything in `frontend/src/` (old pages, contexts, hooks, services, components), `frontend/tailwind.config.js`, `frontend/postcss.config.js`
- Create: `frontend/src/main.tsx`, `frontend/src/app/App.tsx`, `frontend/src/styles/app.css`, `frontend/vitest.config.ts`, `frontend/playwright.config.ts`, `frontend/tests/e2e/smoke.spec.ts`, `LICENSE` (GPL-3.0-or-later)
- Modify: `frontend/package.json`, `frontend/vite.config.ts`, `frontend/tsconfig.json`, `frontend/index.html`, `frontend/vercel.json`, `.gitignore`, `README.md`

**Interfaces:**
- Produces: `npm run dev | build | test | e2e` scripts; `App` with routes `/`, `/convert/:pair`, `/formats`, `/pdf`, `/privacy`, `*` (placeholder components for now).

- [ ] **Step 1:** Write `tests/e2e/smoke.spec.ts`: `home loads and is cross-origin isolated` — `goto('/')`, expect `page.evaluate(() => crossOriginIsolated)` true, expect `getByRole('heading', { level: 1 })` visible, and expect zero requests to any origin other than the app origin.
- [ ] **Step 2:** Run `npx playwright test smoke` → FAIL (old app / no config).
- [ ] **Step 3:** Remove dependencies axios, formik, yup, react-pdf, framer-motion, tailwind v3, postcss, autoprefixer; install the Tech Stack versions above. Vite config: `@vitejs/plugin-react`, `@tailwindcss/vite`, `server.headers` and `preview.headers` with COOP/COEP, `worker.format: 'es'`, drop the `/api` proxy and `manualChunks`. `vercel.json`: keep SPA rewrite, add COOP/COEP/CSP headers and every legacy 301 redirect listed in the spec's "Decommissioning & legacy". Playwright projects: `chromium-desktop`, `webkit-iphone` (`devices['iPhone 15']`), `webkit-ipad` (`devices['iPad Pro 11']`); `webServer` runs `npm run build && npm run preview`.
- [ ] **Step 4:** Run `npm run build && npx playwright test smoke` → PASS on all three projects.
- [ ] **Step 5:** Commit `strip backend and accounts; static Vite 8 + React 19 shell`.

---

### Task 3: Format registry and detection

**Files:**
- Create: `frontend/src/formats/formats.ts`, `frontend/src/formats/detect.ts`, `frontend/src/formats/detect.test.ts`, `frontend/tests/fixtures/` (seed: `sample.png`, `sample.pdf`, `sample.heic`, `sample.csv`, `sample.json`, `sample.docx`, `sample.md`)

**Interfaces:**
- Produces:
  - `type Family = 'document' | 'office' | 'pdf' | 'image' | 'vector' | 'data' | 'spreadsheet' | 'ebook'` (later phases extend)
  - `interface Format { id: string; label: string; ext: string[]; mime: string; family: Family; blurb: string }` — `id` is lowercase, no dot (`'heic'`).
  - `FORMATS: Record<string, Format>`; `formatByExt(ext: string): Format | undefined`
  - `detectFormat(file: File): Promise<string | null>` — magic bytes via `file-type` (`fileTypeFromBlob`) first; for text formats and zip-containers (docx/xlsx/pptx/odt/epub) fall back to extension; JSON vs NDJSON vs plain text sniffed from the first 4 KB.

- [ ] **Step 1:** Tests: `detects png renamed to .pdf as png`, `detects heic named .jpg as heic`, `docx by container + extension`, `csv by extension`, `json vs ndjson sniff`, `unknown returns null`.
- [ ] **Step 2:** Run `npx vitest run src/formats` → FAIL.
- [ ] **Step 3:** Implement. Phase 1 formats: pdf; jpg, png, webp, avif, heic, gif, tiff, bmp, ico, svg (+ any read-only image formats from spike notes); docx, doc, odt, rtf, xlsx, xls, ods, pptx, ppt, odp; md, html, txt, epub, latex, rst, org, asciidoc, typst, ipynb, mediawiki, textile, docbook, fb2, opml; csv, tsv, json, ndjson, xml, yaml, toml, sql.
- [ ] **Step 4:** Run tests → PASS. Commit `format registry and magic-byte detection`.

---

### Task 4: Pair registry, engine protocol and worker runner

**Files:**
- Create: `frontend/src/convert/types.ts`, `frontend/src/convert/pairs.ts`, `frontend/src/convert/runner.ts`, `frontend/src/convert/worker.ts`, `frontend/src/convert/errors.ts`, `frontend/src/convert/runner.test.ts`, `frontend/src/convert/pairs.test.ts`

**Interfaces:**
- Produces:
  - `type EngineId = 'pdf' | 'image' | 'data' | 'docs' | 'office'`
  - `interface OptionField { key: string; label: string; type: 'select' | 'range' | 'toggle' | 'text' | 'password' | 'pages'; default: string | number | boolean; choices?: { value: string; label: string }[]; min?: number; max?: number; step?: number; help?: string }`
  - `interface Pair { from: string; to: string; engine: EngineId; options?: OptionField[]; note?: string; popular?: boolean; maxMB: number }`
  - `interface Action { id: string; label: string; summary: string; engine: 'pdf'; multiple?: boolean; options?: OptionField[]; maxMB: number }`
  - `interface InputFile { name: string; bytes: ArrayBuffer }`; `interface OutputFile { name: string; bytes: ArrayBuffer; mime: string }`
  - `type Job = { kind: 'convert'; from: string; to: string; files: InputFile[]; options: Record<string, unknown> } | { kind: 'action'; action: string; files: InputFile[]; options: Record<string, unknown> }`
  - `type ErrorCode = 'password-required' | 'wrong-password' | 'unsupported' | 'corrupt' | 'too-large' | 'out-of-memory' | 'cancelled' | 'engine-load-failed' | 'unknown'`; `class ConvertError extends Error { code: ErrorCode }`; `messageFor(code: ErrorCode): string` (user copy, spec voice: what happened + what to do).
  - Worker messages: main→worker `{ id: number; job: Job }`; worker→main `{ id; type: 'progress'; value: number /*0..1*/; label?: string } | { id; type: 'done'; files: OutputFile[] } | { id; type: 'error'; code: ErrorCode; message: string }`.
  - Engine module contract (each `src/engines/<id>/index.ts`): `export async function run(job: Job, progress: (value: number, label?: string) => void): Promise<OutputFile[]>`.
  - `runJob(engine: EngineId, job: Job, onProgress: (v: number, label?: string) => void, signal?: AbortSignal): Promise<OutputFile[]>` — one long-lived worker per engine (`new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: engine })`, worker dynamic-imports the engine); abort → `terminate()`, drop from pool, reject `ConvertError('cancelled')`. Files transferred, not copied.
  - `PAIRS: Pair[]`, `ACTIONS: Action[]`, `targetsFor(from: string): Pair[]` (popular first, then by family/label), `findPair(from: string, to: string): Pair | undefined`, `pairSlug(p: Pair): string` (`'heic-to-jpg'`), `parsePairSlug(slug: string): Pair | undefined`.
  - `checkSize(files: File[], maxMB: number): void` throws `ConvertError('too-large')`.

- [ ] **Step 1:** Tests in `runner.test.ts` using a fake engine `test-echo` registered only in tests: `reports progress then done`, `cancel terminates and rejects with cancelled`, `next job after cancel succeeds`, `engine error maps to ConvertError code`, `rejects files over pair maxMB` (no worker created). `pairs.test.ts`: `no duplicate pairs`, `every pair references known formats`, `slug round-trips`, `targetsFor puts popular first`.
- [ ] **Step 2:** Run `npx vitest run src/convert` → FAIL.
- [ ] **Step 3:** Implement. Vitest runs in `happy-dom`; the runner accepts an injectable `createWorker` for tests.
- [ ] **Step 4:** Run → PASS. Commit `pair registry, worker protocol and runner`.

---

### Task 5: Brand, design tokens and UI primitives

**Files:**
- Modify: `frontend/src/styles/app.css` (Tailwind v4 `@theme` tokens, `@custom-variant dark (&:where(.dark, .dark *))`, base type scale), `frontend/src/brand/Logo.tsx`, `frontend/public/favicon.svg`, `frontend/public/icons/` (192/512/maskable PNGs rendered from the SVG), `frontend/src/ui/Button.tsx`, `frontend/src/ui/Chip.tsx`, `frontend/src/ui/Sheet.tsx`, `frontend/src/ui/ThemeToggle.tsx`, `frontend/src/ui/contrast.test.ts`, `frontend/src/layout/Shell.tsx`

**Interfaces:**
- Produces: `<Logo size?: number; wordmark?: boolean; spinning?: boolean />` (two offset elliptical arcs + marigold seam dot; `spinning` wraps the threads for loading states); `<Button variant: 'primary' | 'secondary' | 'ghost'; size?: 'md' | 'lg' />`; `<Chip selected?: boolean />` (44px min height); `<Sheet open; onClose; title>` — bottom sheet < 768px (drag handle, swipe-down + close button, focus trap via `<dialog>`), side panel ≥ 768px (inline, no overlay); `<Shell>` header (logo, "Formats", "PDF tools", theme toggle, network indicator slot) + footer.
- Tokens as CSS vars: `--color-silk`, `--color-mulberry`, `--color-mulberry-600`, `--color-thread`, `--color-marigold`, `--color-leaf`, `--color-ember`; fonts `--font-display: 'Bricolage Grotesque Variable'`, `--font-sans: 'Atkinson Hyperlegible Next Variable'`.

- [ ] **Step 1:** `contrast.test.ts`: `every text/background token pair is ≥ 4.5:1 in light and dark` — pairs: mulberry/silk, mulberry-600/silk, mulberry/marigold, mulberry/thread, leaf/silk, ember/silk, and dark equivalents. WCAG relative-luminance formula inline in the test.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement tokens and components; adjust any token that fails by the smallest lightness change and update the spec table to match.
- [ ] **Step 4:** Run vitest → PASS. Playwright `shell.spec.ts`: `header controls are ≥44px and keyboard reachable`, `theme toggle persists across reload without flash`. → PASS.
- [ ] **Step 5:** Commit `Cocoon brand, tokens and UI primitives`.

---

### Task 6: Data engine

**Files:**
- Create: `frontend/src/engines/data/index.ts`, `frontend/src/engines/data/table.ts`, `frontend/src/engines/data/data.test.ts`; Modify: `frontend/src/convert/pairs.ts`

**Interfaces:**
- Consumes: engine contract (Task 4).
- Produces: `run(job)` for pairs among tabular {csv, tsv, json, ndjson, xlsx, xls, ods, html, md, sql} and tree {json, yaml, toml, xml}. Tabular converts through `type Table = { columns: string[]; rows: unknown[][]; sheet?: string }[]` (one per sheet; csv/tsv/md/sql outputs of multi-sheet input become one file per sheet). Tree converts through plain JS values. json↔csv: array of flat objects ↔ table; nested values JSON-stringified in cells. Options: `delimiter` (csv out), `header` toggle, `sheet` select (spreadsheet in), `pretty` toggle (json out), `tableName` text (sql out, default `data`).

- [ ] **Step 1:** Tests (node, direct `run` calls): `csv to json round-trips including quotes, commas, newlines and UTF-8`, `xlsx with two sheets to csv yields two files`, `json array of objects to xlsx opens with SheetJS`, `yaml to toml to json preserves nested values`, `xml to json keeps attributes under @_`, `csv to sql escapes single quotes`, `malformed json throws corrupt`.
- [ ] **Step 2:** FAIL → **Step 3:** implement; install SheetJS from `https://cdn.sheetjs.com/xlsx-<latest>/xlsx-<latest>.tgz`; register pairs (popular: csv→xlsx, xlsx→csv, json→csv, csv→json, xlsx→json), `maxMB: 100`.
- [ ] **Step 4:** PASS. Commit `data engine`.

---

### Task 7: Converter flow UI (master screen)

**Files:**
- Create: `frontend/src/converter/state.ts`, `frontend/src/converter/state.test.ts`, `frontend/src/converter/naming.ts`, `frontend/src/converter/naming.test.ts`, `frontend/src/converter/Converter.tsx`, `Cocoon.tsx`, `FileList.tsx`, `TargetPicker.tsx`, `OptionsForm.tsx`, `Results.tsx`, `zip.ts`, `share.ts`, `frontend/tests/e2e/converter.spec.ts`

**Interfaces:**
- Consumes: `detectFormat`, `FORMATS`, `targetsFor`, `findPair`, `ACTIONS`, `runJob`, `checkSize`, `messageFor`.
- Produces:
  - `type Stage = 'empty' | 'ready' | 'options' | 'running' | 'done'`; `interface Group { from: string; files: File[]; target?: string /* format id or 'action:<id>' */; options: Record<string, unknown> }`; `interface State { stage: Stage; groups: Group[]; progress: Record<string, number>; results: OutputFile[]; error?: { code: ErrorCode; groupFrom: string } }`
  - `reducer(state: State, event: Event): State` with events `add(files: {file: File; format: string | null}[])`, `remove(index)`, `setTarget(from, target)`, `setOption(from, key, value)`, `start`, `progress(key, value)`, `finish(results)`, `fail(code, from)`, `reset`. Unknown-format files go to a group `from: 'unknown'` that shows "We can't read this file type yet" with a link to `/formats`.
  - `uniqueName(base: string, ext: string, taken: Set<string>): string` (`scan.png`, `scan (2).png`).
  - `<Converter initialTarget?: string; initialAction?: string />` — used by `/`, `/convert/:pair`, `/pdf`.
  - `zipAll(files: OutputFile[]): Blob` (fflate `zipSync`, level 0 for already-compressed outputs); `shareFiles(files: OutputFile[]): Promise<boolean>` (Web Share API Level 2, returns false if unsupported → caller falls back to download).
- Behaviour per spec "Master flow" steps 1–7 and "Layout by device". Cocoon: SVG capsule with the file extension in Bricolage at display size; during `running` two thread paths animate `stroke-dashoffset` from progress (motion `useSpring`), at `done` the shell parts and the extension's `font-variation-settings` width animates from old to new extension. Reduced motion → `<progress>` bar. Sticky bottom action bar on phone ("Convert 3 files" / "Download all"). Paste (`paste` event) and page-wide drop supported; `⌘/Ctrl+O` opens picker, `Enter` converts. Phone: "Take photo" button (`<input capture="environment" accept="image/*">`). Lossy pairs show `pair.note` above the Convert button. Progress region is `aria-live="polite"`.

- [ ] **Step 1:** `state.test.ts`: `mixed batch groups by format`, `targets per group are independent`, `unknown files land in unknown group`, `fail keeps files so user can retry`, `reset returns to empty with no groups or results`. `naming.test.ts`: `duplicate names get (2), (3)`, `keeps unicode names`, `strips path separators`.
- [ ] **Step 2:** FAIL → **Step 3:** implement reducer and naming → PASS.
- [ ] **Step 4:** `converter.spec.ts` (all 3 Playwright projects, uses the data engine): `drop csv, pick xlsx, download has .xlsx and opens`, `batch of two csv gives zip with two files`, `cancel returns to ready`, `phone shows bottom sheet for options and sticky action bar`, `desktop shows options panel inline`, `keyboard-only: open picker, choose target, convert, download`, `axe: no serious violations on each stage`.
- [ ] **Step 5:** Implement components until e2e PASS. Commit `master converter flow`.

---

### Task 8: PDF engine (conversions + actions) and page organiser

**Files:**
- Create: `frontend/src/engines/pdf/index.ts`, `pdf/ops.ts` (merge, split, pages, rotate, protect, unlock, watermark, pageNumbers, compress), `pdf/render.ts` (pdf.js page → image, text extraction), `pdf/ops.test.ts`, `frontend/src/converter/PageGrid.tsx`, `frontend/tests/e2e/pdf.spec.ts`; Modify: `pairs.ts`

**Interfaces:**
- Produces pairs: pdf→jpg, pdf→png, pdf→webp (one image per page; options `dpi` 72/150/300 default 150, `pages`), jpg/png/webp/heic*/avif*/tiff*→pdf (*via image engine decode first: pdf engine calls `runJob('image', …→png)` from main thread orchestration, not worker-to-worker; options `pageSize` fit/A4/Letter, `margin`), pdf→txt (text per page, blank line between pages).
  Actions (`ACTIONS`): `merge` (multiple, order = list order, reorder via up/down buttons), `split` (options: `mode` every-page / ranges, `ranges` text like `1-3,5`), `organize` (PageGrid: select, rotate 90°, delete, move up/down — buttons, not drag-only), `compress` (options `level`: light = object streams only; balanced = re-encode DCT images at q75, max 2000px; strong = q55, max 1400px; FlateDecode images left untouched with `shortcut:` comment), `protect` (password + confirm, permissions toggles: print, copy, edit; AES-256), `unlock` (password), `watermark` (text, opacity, position center/diagonal/footer), `page-numbers` (position, start at).
  Every op loading a PDF: encrypted without password → `ConvertError('password-required')`; wrong → `'wrong-password'`. UI then shows a password field inline on that group and retries.
- Port the existing logic in old `backend/src/services/{protect,watermark,split,merge,compress}PdfService.ts` (read from git history: `git show main:backend/src/services/<file>`), keeping its validation (min password length 4, range parsing errors).

- [ ] **Step 1:** `ops.test.ts` (node with pdf-lib fixtures generated in the test): `merge keeps page count and order`, `split ranges 1-3,5 gives two docs with 3 and 1 pages`, `invalid range "5-2" throws unsupported with message`, `rotate and delete in organize`, `protect then load without password throws password-required`, `unlock with wrong password throws wrong-password`, `compress balanced output ≤ input size on image-heavy fixture`, `watermark adds text to every page`.
- [ ] **Step 2:** FAIL → **Step 3:** implement → PASS.
- [ ] **Step 4:** `pdf.spec.ts`: `encrypted pdf prompts for password then converts`, `organize: rotate page 2 and delete page 3, result has n-1 pages`, `pdf to jpg on iPhone viewport returns zip of pages`, `merge reorder with buttons only`. → PASS.
- [ ] **Step 5:** Commit `pdf engine, actions and page organiser`.

---

### Task 9: Image engine

**Files:**
- Create: `frontend/src/engines/image/index.ts`, `frontend/tests/e2e/image.spec.ts`; Modify: `pairs.ts`, `formats.ts`

**Interfaces:**
- Produces: `run(job)` using magick-wasm (wasm loaded via `?url` import, initialised once per worker). Pairs = (readable formats from spike notes) × (writable formats from spike notes) minus identity, minus nonsensical (anything → ico only from square-able inputs is fine; ico output resizes to 256). Options for every pair: `quality` range 1–100 default 85 (lossy targets only), `maxSize` select original/4096/2048/1080/512, `stripMetadata` toggle default **true** with help "Removes location, camera and date info". Popular: heic→jpg, png→jpg, jpg→png, webp→jpg, jpg→webp, avif→jpg, png→webp, svg→png. `maxMB: 80` (phone), noted in copy.

- [ ] **Step 1:** `image.spec.ts`: `heic to jpg produces valid jpeg (magic FF D8 FF)`, `stripMetadata removes GPS EXIF` (fixture with GPS; assert via magick read in page), `maxSize 1080 bounds the long edge`, `svg to png renders at intrinsic size`.
- [ ] **Step 2:** FAIL → **Step 3:** implement → PASS. Commit `image engine`.

---

### Task 10: Docs engine (pandoc) and PDF text-flow

**Files:**
- Create: `frontend/src/engines/docs/index.ts`, `frontend/src/engines/docs/pdfToMarkdown.ts`, `frontend/src/engines/docs/pdfToMarkdown.test.ts`, `frontend/tests/e2e/docs.spec.ts`; Modify: `pairs.ts`

**Interfaces:**
- Produces: pandoc pairs among readers {md, html, docx, odt, rtf, epub, latex, rst, org, asciidoc†, typst, ipynb, txt, mediawiki, textile, docbook, fb2, opml} and writers {md, html (standalone, embedded resources), docx, odt, rtf, epub, latex, rst, org, asciidoc, typst, ipynb, txt (plain), mediawiki, textile, docbook, fb2, pptx}; † asciidoc is write-only in pandoc — register accordingly from `pandoc --list-input-formats` output called once in a test. Docx/odt/epub images carried through pandoc's media bag. Plus pdf→docx, pdf→epub, pdf→md, pdf→html via `pdfToMarkdown` then pandoc; these carry `note: "Layout is simplified — text, headings, lists and images are kept."`
- `pdfToMarkdown(bytes: ArrayBuffer): Promise<string>`: pdf.js text items grouped into lines (same y within 2pt) then paragraphs (gap > 1.5× median line height); font size ≥ 1.35× body median → `#`, ≥ 1.15× → `##`; lines starting with `•`, `-`, `\d+\.` → list items; hyphenated line-ends joined.
- Popular: md→docx, docx→md, html→docx, docx→html, md→pdf is NOT in this engine (office handles html→pdf if spike allows; else omitted), epub→docx, ipynb→html.

- [ ] **Step 1:** `pdfToMarkdown.test.ts` (fixture PDFs generated with pdf-lib in test): `large font becomes heading`, `bullets become list`, `hyphenated words joined`. Multi-column reading order is a known limit: leave a `shortcut:` comment in `pdfToMarkdown.ts`.
- [ ] **Step 2:** `docs.spec.ts`: `md to docx output is a zip containing word/document.xml`, `docx with image to epub keeps image`, `pdf to docx shows simplified-layout note before convert`.
- [ ] **Step 3:** implement → PASS. Commit `docs engine and pdf text-flow`.

---

### Task 11: Office engine (LibreOffice WASM)

**Files:**
- Create: `frontend/src/engines/office/index.ts`, `frontend/src/converter/EngineDownload.tsx`, `frontend/tests/e2e/office.spec.ts`; Modify: `pairs.ts`, `vite.config.ts` (copy wasm assets to `public/wasm/` at build if self-hosted)

**Interfaces:**
- Produces: pairs per spike-chosen package: {doc, docx, odt, rtf} → pdf; {xls, xlsx, ods} → pdf; {ppt, pptx, odp} → pdf; doc↔docx↔odt↔rtf; xls↔xlsx↔ods; ppt↔pptx↔odp; html→pdf; txt→pdf; md→pdf as docs(md→html) then office(html→pdf) chained in main-thread orchestration. Popular: docx→pdf, xlsx→pdf, pptx→pdf, doc→docx. `maxMB: 50`.
- `<EngineDownload engine sizeMB onConfirm />`: shown before first use of the office engine when not yet cached ("Cocoon needs a one-time 50 MB download to convert Office files. It's saved for offline use."); auto-confirms on non-cellular when `navigator.connection.type` is available and not `cellular`; otherwise asks. Engine-cached check: `caches.match` on the wasm URL.
- Mobile capability probe: `navigator.deviceMemory < 4` (where available) → show "Works best on a computer" note but still allow.

- [ ] **Step 1:** `office.spec.ts` (chromium-desktop + webkit-iphone): `docx with table and image to pdf keeps 2 pages and the image` (pdf.js: page count, `getOperatorList` contains paintImageXObject), `xlsx to pdf`, `pptx to pdf page count equals slide count`, `first use shows download prompt, second use does not`.
- [ ] **Step 2:** FAIL → **Step 3:** implement → PASS. Commit `office engine`.

---

### Task 12: Pages — landing, pair pages, formats catalogue, PDF tools, privacy

**Files:**
- Create: `frontend/src/pages/Home.tsx`, `ConvertPair.tsx`, `Formats.tsx`, `PdfTools.tsx`, `Privacy.tsx`, `NotFound.tsx`, `frontend/src/layout/NetworkPanel.tsx`, `frontend/src/layout/Seo.tsx`, `frontend/src/search/searchPairs.ts`, `frontend/src/search/searchPairs.test.ts`, `frontend/tests/e2e/pages.spec.ts`

**Interfaces:**
- Consumes: `<Converter>`, `PAIRS`, `ACTIONS`, `FORMATS`, `parsePairSlug`, `pairSlug`.
- Produces: `searchPairs(query: string): Pair[]` — accepts "heic to jpg", "heic jpg", "jpg", "word to pdf" (aliases: word→docx, excel→xlsx, powerpoint→pptx, image→jpg/png, photo→heic/jpg, ebook→epub, spreadsheet→xlsx), ranked popular-first; `<Seo title description canonical />` using `import.meta.env.VITE_SITE_URL`; `<NetworkPanel>` listing `performance.getEntriesByType('resource')` grouped by origin with bytes, plus a live "Files uploaded: 0" line (explained, not a fake counter: the app has no upload code path and CSP blocks other origins).
- Home copy (exact): H1 "Turn any file into the one you need." Sub: "Everything happens on your device. Your files are never uploaded — it even works in airplane mode." Then sections: what it converts (families with 3 real pair links each), "Try it in airplane mode" proof, network panel teaser, PDF tools, install app, FAQ (6 Qs: is it free, is it private, how big can files be, why a one-time download for Office, does it work offline, what's not supported yet).
- `/convert/:pair`: H1 "Convert {FROM} to {TO}" (labels), pair note, Converter with `initialTarget`; invalid slug → NotFound with search.
- `/formats`: search box + families, each format listing its targets as links.
- `/privacy`: plain-language explanation, full network panel, engine list with licenses (GPL notice + source link).

- [ ] **Step 1:** `searchPairs.test.ts`: `"word to pdf" → docx→pdf first`, `"heic" lists heic targets popular first`, `"jpg png" → jpg→png`, `nonsense → []`.
- [ ] **Step 2:** `pages.spec.ts`: `every PAIRS slug renders its page with correct h1` (loop), `legacy /pdf-to-word redirects to /convert/pdf-to-docx` (against `vercel.json` rules via a small redirect check in the test reading the JSON), `privacy network panel shows only app origin + allowed engine origins`, `axe on each page`, `no horizontal scroll at 320px width`.
- [ ] **Step 3:** implement → PASS. Commit `landing, pair pages, catalogue, pdf tools and privacy`.

---

### Task 13: PWA and offline

**Files:**
- Modify: `frontend/vite.config.ts` (vite-plugin-pwa `generateSW`, `registerType: 'prompt'`, manifest name "Cocoon", short_name "Cocoon", theme/background from tokens, icons from Task 5, `scope: '/'`, `start_url: '/'`, `display: 'standalone'`, share_target accepting files → `/`), `frontend/src/app/UpdatePrompt.tsx`, `frontend/tests/e2e/offline.spec.ts`
- Runtime caching: engine wasm/js chunks `CacheFirst`, cache name `cocoon-engines`, no expiry; app shell precached.

- [ ] **Step 1:** `offline.spec.ts` (chromium): `after one csv→xlsx and one png→jpg online, context.setOffline(true), reload, both conversions still work`.
- [ ] **Step 2:** FAIL → **Step 3:** implement → PASS. Commit `installable PWA with offline engines`.

---

### Task 14: Pair matrix gate, CI, README

**Files:**
- Create: `frontend/tests/e2e/matrix.spec.ts`, `frontend/tests/validate.ts`, `.github/workflows/ci.yml`; Modify: `README.md`, `frontend/tests/fixtures/` (one fixture per input format)

**Interfaces:**
- `validateOutput(formatId: string, bytes: Uint8Array): Promise<void>` — magic bytes for binary formats; parse for text (JSON.parse, YAML/TOML/XML parse, CSV non-empty with header); zip containers contain their marker file (`word/document.xml`, `xl/workbook.xml`, `ppt/presentation.xml`, `mimetype` for odt/ods/odp/epub).
- `matrix.spec.ts`: for every `Pair` in `PAIRS` and every `Action`, run through the real UI-less path (`window.__cocoon.runJob`, exposed only when `import.meta.env.MODE === 'test'`) with `tests/fixtures/sample.<from>` and validate. A pair without a fixture fails the test.
- CI: on PR and push to `main`: `npm ci`, typecheck, `vitest run`, `playwright install --with-deps chromium webkit`, `playwright test`; office tests in a separate job with `actions/cache` on the wasm assets.

- [ ] **Step 1:** Write `matrix.spec.ts` + `validate.ts`; run → expect failures listing missing fixtures. **Step 2:** add fixtures (generate text/data/doc fixtures with a committed script `frontend/scripts/make-fixtures.mjs`; binary images from magick in node; HEIC/RAW fixtures sourced from public-domain samples, licence noted in `tests/fixtures/README.md`).
- [ ] **Step 3:** Run full suite → PASS. Record the tested pair count in README (300+ is the program target, not a Phase 1 bar).
- [ ] **Step 4:** README: what Cocoon is, privacy model, supported formats (generated table from registry via `frontend/scripts/formats-table.mjs`), dev commands, license, decommission checklist for the owner. Commit `pair matrix gate, CI and README`.

---

## Final verification

- [ ] `npm run build` clean; `npx vitest run` and `npx playwright test` green on all projects.
- [ ] Manual pass on a real phone over LAN (`npm run preview -- --host`), screenshots of each stage reviewed against the spec's brand and layout rules (ui-ux-pro-max pre-delivery checklist).
- [ ] Lighthouse mobile on `/`: Performance ≥ 90, Accessibility 100, Best Practices ≥ 95.
