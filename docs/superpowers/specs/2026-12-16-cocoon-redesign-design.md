# Cocoon — in-browser universal file converter (redesign)

Date: 2026-12-16 · Status: approved direction (owner delegated all calls to Claude)

## Intent

Rebuild the old "Mypdftools" PDF app into **one master converter** that anyone, in any
field, can use to turn a file into the format they need — common and niche — with a UI
good enough that people point to it as an example. Mobile is the hero; tablet and desktop
must be just as good.

Why: today's conversions break formatting (production runs on Render free tier as plain
Node, so LibreOffice/Ghostscript/qpdf/Tesseract never run and every tool falls back to a
weak JS approximation), the UI is a set of separate PDF pages, and accounts add risk with
no value. The owner wants privacy-first and robust: a credible replacement for paid
enterprise converters.

## Goals

- Every conversion runs **on the user's device** (WebAssembly + browser APIs). No file
  byte is ever sent to any server. No backend at all.
- A **wide** catalogue: 300+ input→output pairs across documents, office, PDF, images,
  RAW photos, vector, audio, video, subtitles, ebooks, data, spreadsheets, fonts,
  archives, 3D, GIS, email.
- One master flow: drop anything → we detect it → offer every target it can become →
  convert (single or batch) → download / share / save all as ZIP.
- PDF tools (merge, split, reorder/rotate/delete pages, compress, protect, unlock,
  watermark, page numbers, OCR, extract images/text) live in the same flow as "actions".
- Installable PWA that works offline after engines are cached.
- Conversions are **verified**: every advertised pair has an automated browser test
  with a real fixture and an output check.

## Non-goals

- Accounts, history, dashboards, usage analytics, contact form backend — all removed.
- Server-side conversion of any kind (approach B was rejected).
- MOBI/AZW3 (needs Calibre; no WASM build), DWG (proprietary), editing documents.
- Paid tiers, ads, trackers.

## Anti-goals (failure even if it "works")

- A conversion that silently drops content or breaks layout without telling the user.
  Lossy pairs must say what is lost before the user converts.
- Any network request carrying file data, or any third-party script/analytics.
- A UI that feels like a generic SaaS template or a wall of identical tool cards.
- Freezing the main thread / tab crashes on phones with no warning.
- Advertising a pair we don't test.

## Constraints

- Static hosting on Vercel (existing `frontend/vercel.json`). Must send
  `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`
  so SharedArrayBuffer is available (LibreOffice WASM, ffmpeg multi-thread).
- Engines are big; each loads lazily only when a conversion needs it, inside a Web Worker.
- Mobile Safari memory is the tightest constraint; warn above engine-specific size limits.
- Licenses: pandoc-wasm and @ffmpeg/core are GPL-2.0+, so the repo is relicensed
  **GPL-3.0-or-later** (Claude's call). Fonts OFL. All other deps MIT/BSD/Apache/MPL.
- No AGPL dependencies (rules out Ghostscript-wasm and mupdf.js).

## Approaches considered

- **A. 100% in-browser (chosen by owner).** Strongest privacy promise ("works in airplane
  mode"), free static hosting, no ops. Cost: large lazy engine downloads; Office→PDF
  depends on LibreOffice WASM (~50 MB compressed, one-time, cached).
- **B. Hybrid local + small LibreOffice server.** Better Office fidelity, but paid hosting
  and a weaker privacy promise. Rejected.
- **C. Keep server-first.** The current failure mode. Rejected.

## Brand & identity (Claude's calls)

**Name: Cocoon.** The file transforms inside a closed shell on your own device and comes out
as something new — privacy and transformation in one word, easy to say in any language.
Tagline: *"Turn any file into the one you need. It never leaves your device."*

**Logo:** an upright cocoon built from two offset elliptical arcs (two silk threads
wrapping), with a small marigold dot at the seam — the new form emerging. Single-colour
SVG mark + wordmark set in Bricolage Grotesque. The mark animates (threads wrap) as the
app's loading/progress motif.

**Palette** (deliberately avoiding cream+terracotta, black+acid-green, navy+green):

| Token | Light | Dark | Role |
|---|---|---|---|
| silk | `#F7F6FA` | `#170D17` | page background (cool, faintly lilac — not cream) |
| mulberry | `#3B1238` | `#F3E9F1` | ink: text, logo, primary buttons (silkworms feed on mulberry) |
| mulberry-600 | `#6B2A63` | `#D9A6CF` | interactive, links, focus ring |
| thread | `#E7E2EE` | `#2C1D2B` | hairlines, surfaces, input fills |
| marigold | `#F4B23E` | `#F4B23E` | the one accent: progress, the "done" moment, logo seam (text on it is mulberry) |
| surface | `#FFFFFF` | `#211520` | raised panels, chips |
| ink-soft | `#6B5868` | `#B9A6B5` | secondary text |
| on-marigold | `#3B1238` | `#3B1238` | text on marigold in both themes |
| leaf | `#2F7D5B` | `#7BC8A2` | success semantics only |
| ember | `#C2362F` | `#FF8A80` | error semantics only |

All text pairs meet WCAG AA 4.5:1; verify with a contrast check during build.

**Type:** self-hosted via Fontsource (no Google Fonts requests).
- Display: **Bricolage Grotesque** (variable; weight + width + optical size). Used
  actively: file extensions are set large in Bricolage, and the width axis animates
  as `.heic` becomes `.jpg`.
- Body/UI: **Atkinson Hyperlegible Next** (variable) — designed for legibility, fits
  "anyone from any field".
- No monospace labels, no all-caps eyebrows. Extensions shown lowercase with the dot.
- Scale (mobile → desktop): 14 / 16 (base) / 18 / 22 / 28 / 36→48 / 48→80 display.

**Motion:** one orchestrated moment — the **cocoon**: when a conversion runs, silk lines
wrap the file capsule in step with real progress, then the shell parts to reveal the new
extension. Everything else is responsive feedback only (press, sheet open, list
reorder). Spring-based via framer-motion (already installed). `prefers-reduced-motion`
→ a plain progress bar and instant states.

## Experience

### Routes

- `/` — landing **and** the converter (the drop zone is the hero, usable immediately).
- `/convert/:from-to-:to` (e.g. `/convert/heic-to-jpg`) — same converter, target
  pre-selected, pair-specific heading/notes (shareable, SEO-friendly).
- `/formats` — searchable catalogue of every format and pair, grouped by field.
- `/pdf` — PDF actions entry (same converter with action list first).
- `/privacy` — how it works, the network-transparency panel, licenses.
- Everything else 404 → home with search.

### Master flow (one screen, state machine)

1. **Empty** — the cocoon drop zone. Mobile: big tap target, "Choose files" (file
   picker), "Take photo" (camera capture → image/PDF/OCR), paste from clipboard.
   Desktop: drag-and-drop anywhere on the page + keyboard shortcut. Below: search box
   ("heic to jpg", "video to gif") that jumps to a pair.
2. **Files added** — file chips (name, detected format, size, thumbnail where cheap).
   Format is detected by magic bytes first, extension second. Mixed batches are grouped
   by format.
3. **Choose target** — "Turn into": the 3–6 most common targets for that input as large
   chips, then "All formats" grouped by family. PDF inputs also show actions. Lossy or
   simplified pairs show a one-line note before converting ("Layout is simplified —
   text, headings and images are kept").
4. **Options** — only when the pair has options (quality, size, page range, bitrate,
   password…). Mobile: bottom sheet. Tablet/desktop: right-hand panel. Sensible
   defaults so most people never open it.
5. **Converting** — the cocoon animation tied to real progress; per-file progress for
   batches; cancel at any time. Work happens in a Web Worker; UI stays responsive.
6. **Done** — result cards with preview where cheap, size before→after, **Download**,
   **Share** (Web Share API on mobile), **Save all (.zip)**, "Convert again" / "Convert
   to something else". Results are object URLs; "Clear" revokes them.
7. **Errors** — say what happened and what to do ("This PDF is password-protected.
   Enter the password to continue."), never a raw stack.

### Layout by device

- **Phone (hero):** single column, thumb-zone primary actions, sticky bottom action bar
  ("Convert 3 files"), bottom sheets, 44px+ targets, safe-area insets.
- **Tablet:** two columns from 768px (files left, target/options right); works in both
  orientations and split view.
- **Desktop:** two columns, wider drop surface, keyboard: `⌘/Ctrl+O` open, `⌘/Ctrl+K`
  format search, `Enter` convert.

### Landing content (below the converter on `/`)

Short and specific: what it converts (fields with real example pairs, linking to
`/convert/...`), the airplane-mode proof ("turn on airplane mode and try it"), the
network panel, PDF actions, install-as-app, FAQ. No logo walls, testimonials or fake
stats.

### Privacy & transparency

- No backend, no cookies, no analytics, no third-party scripts.
- Strict CSP: `connect-src` limited to self plus the named engine CDNs (ZetaOffice,
  tesseract language data) — which serve code/models only.
- Self-host engines in `public/` where file-size limits allow; otherwise pinned CDN
  URLs that send CORP headers.
- `/privacy` and a small footer "Network" panel list every request the page has made
  this session (Resource Timing API) so users can verify nothing was uploaded.
- Service worker caches the app and engines for offline use.

## Engines & coverage

Each engine is a lazily loaded worker module implementing one interface:
`convert(input: File[], from, to, options, onProgress, signal) → Blob[]`. A single
**format registry** (id, label, extensions, MIME, magic bytes, family) and a
**pair registry** (from, to, engine, options schema, fidelity note, max size, tested flag)
drive detection, the UI, `/formats`, routes and the test suite. Only pairs with a passing
test are shown (`tested: true` gate, enforced in CI).

| Engine | Library | Covers |
|---|---|---|
| image | `@imagemagick/magick-wasm` + canvas | jpg, png, webp, avif, heic/heif, jxl, gif, tiff, bmp, ico, tga, psd (read), RAW dng/cr2/nef/arw (read, if delegate present), svg→raster, resize/quality options. Exact list confirmed at runtime from `Magick.supportedFormats`; registry only lists what the build supports. |
| vector | `imagetracerjs`, canvas | png/jpg → svg (tracing), svg → png/jpg/webp/pdf |
| media | `@ffmpeg/ffmpeg` (`core` single-thread; `core-mt` when cross-origin isolated) | video mp4, webm, mov, mkv, avi, gif; audio mp3, wav, ogg, flac, m4a/aac, opus; video→audio, video→gif, trim/compress options |
| subtitles | ffmpeg / small TS | srt ↔ vtt ↔ ass |
| docs | `pandoc-wasm` | md, html, docx, odt, rtf, epub, latex, rst, org, asciidoc, typst, ipynb, txt, mediawiki, textile, docbook, fb2, jats, opml, pptx (out) |
| office | LibreOffice WASM: `@matbee/libreoffice-converter` (npm-pinned, self-hosted) or ZetaOffice via `zetajs` — spike 1 picks | doc/docx/odt/rtf/xls/xlsx/ods/ppt/pptx/odp → pdf at full fidelity; doc↔docx↔odt, xls↔xlsx↔ods, ppt↔pptx↔odp. ~50 MB one-time download, shown up front with a "Download engine (50 MB)" confirmation on cellular. |
| pdf | `@cantoo/pdf-lib`, `pdfjs-dist` | merge, split, extract/reorder/rotate/delete pages, protect (AES-256), unlock, watermark, page numbers, compress (image re-encode + object streams), pdf→jpg/png per page, images→pdf, pdf→txt/md/html, pdf→docx (text-flow, layout simplified, labelled) |
| ocr | `tesseract.js` | image/scanned pdf → txt, searchable pdf; language picker (models fetched on demand) |
| data | SheetJS (CDN tarball), `papaparse`, `js-yaml`, `smol-toml`, `fast-xml-parser` | csv, tsv, json, ndjson, xml, yaml, toml, xlsx, xls, ods, html table, markdown table, sql inserts |
| fonts | `fonteditor-core` | ttf, otf, woff, woff2, eot, svg-font (where supported) |
| archives | `libarchive.js` (read), `fflate` (write) | zip, tar, tar.gz, 7z, rar (read) → zip / tar.gz; "extract all" |
| 3D | `three` loaders/exporters | stl ↔ obj ↔ ply ↔ glb/gltf |
| geo | `@tmcw/togeojson`, `tokml`, small TS | gpx, kml, geojson, csv (lat/lon) |
| email | `postal-mime` | eml → html, txt, pdf (via print-to-pdf path), attachments → zip |

## Technical decisions (Claude's calls)

- **Delete `backend/`**, `render.yaml`, `RENDER_DEPLOYMENT.md`, auth/dashboard/profile/
  usage/contact code. Frontend becomes the repo's app (keep `frontend/` folder to limit
  churn).
- Upgrade toolchain: React 19, Vite (latest), Tailwind v4 (CSS-first tokens), TypeScript
  latest, `vite-plugin-pwa`. Keep framer-motion (→ `motion`), lucide-react, sonner,
  react-router, clsx, tailwind-merge. Drop axios, formik, yup, react-pdf.
- Workers: one module worker per engine, a tiny typed message protocol (no Comlink).
  Inputs/outputs transferred as ArrayBuffers. Cancellation via `AbortSignal` →
  `worker.terminate()`.
- Batch queue runs files sequentially per engine (memory), engines in parallel.
- Testing: **Vitest** for registries/detection/pure transforms; **Playwright** (Chromium +
  WebKit + mobile viewports) running every registered pair against a fixture in
  `frontend/tests/fixtures/` and checking output magic bytes / parse-ability. CI gate:
  a pair without a passing test cannot be `tested: true`.
- Deployment: Vercel static with COOP/COEP + CSP headers in `vercel.json`.

## Risks & spikes (do these first)

1. **ZetaOffice in iOS Safari / Android Chrome** under COEP on Vercel — memory and load
   time. If it fails on mobile, office pairs show "Works best on desktop" on phones
   (detected by a capability probe), still offered.
2. **magick-wasm delegates** — confirm HEIC, AVIF, JXL, RAW, PSD at runtime; drop what's
   missing from the registry.
3. **ffmpeg single-thread on mid-range phones** — set per-pair max sizes from measured
   throughput.
4. **COEP require-corp** with CDN-hosted engines — confirm CORP headers or self-host.
5. **Vercel static asset size limits** for 30 MB+ wasm files — confirm or move to CDN.

## Release phases (Claude's call)

"300+ pairs" is the program target, not the first-launch bar. Ship in phases; each phase
deploys only tested pairs.

1. **Foundation + core** — brand, shell, master flow, PWA, privacy panel; engines: pdf,
   image, data, docs (pandoc), office (LibreOffice WASM — Word→PDF is the single most
   common conversion and the old app has it, so it must be in the launch; gated on spike 1).
   Replaces the old app at launch.
2. **Media** — ffmpeg (audio, video, gif, subtitles), OCR.
3. **Packaging** — fonts, archives.
4. **Niche** — vector tracing, 3D, geo, email.

## Decommissioning & legacy (Claude's call)

- Claude does **not** touch external services. The owner shuts down the Render service,
  the MongoDB Atlas database (user records), the Google OAuth client and SMTP credentials,
  and rotates anything in the untracked `atlas-credentials.env` (never committed; delete
  it locally once Atlas is gone).
- Domain is not fixed: canonical/OG URLs come from `VITE_SITE_URL`; the PWA manifest uses
  relative `scope`/`start_url: "/"` so it works on any origin.
- Old routes 301 in `vercel.json`: `/merge-pdf`, `/split-pdf`, `/compress-pdf`,
  `/protect-pdf`, `/unlock-pdf`, `/watermark-pdf`, `/pdf-ocr` → `/pdf?action=…`;
  `/pdf-to-word` → `/convert/pdf-to-docx`, `/word-to-pdf` → `/convert/docx-to-pdf`,
  `/image-to-pdf` → `/convert/jpg-to-pdf`, `/pdf-to-text` → `/convert/pdf-to-txt`,
  `/pdf-to-epub` → `/convert/pdf-to-epub` (pdf→epub added: text-flow via pandoc, labelled
  "layout simplified"); `/tools` → `/formats`; `/login`, `/register`, `/my-dashboard`,
  `/profile`, `/contact` → `/`.

## CI (Claude's call)

GitHub Actions on PRs and `main`: typecheck, Vitest, Playwright (Chromium + WebKit,
mobile + desktop viewports). Merges to `main` are gated on it; Vercel deploys from `main`.
Office-engine tests run in a separate job with the engine cached between runs.

## Left to the builder

Component structure, exact copy beyond what's above, icon choices (lucide), exact
spring values, chunking strategy, fixture contents, per-pair option schemas.
