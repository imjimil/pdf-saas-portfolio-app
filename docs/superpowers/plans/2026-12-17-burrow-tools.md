# Burrow tools: spec and index

This is the **spec** for the next round of Burrow features, and the index of the plans that build it.
Each plan stands alone, ends in working, tested software, and is meant to be run in order.

Picked by the owner (2026-12-17): open with Burrow, image tools, batch compression, sign, fill forms,
redact, compare, background removal + upscaling.

## Plans, in order

| # | Plan | Builds | Depends on |
| --- | --- | --- | --- |
| 1 | [Tools foundation](2026-12-17-01-tools-foundation.md) | Actions on any engine, tool panels, Tools hub and tab, Open with Burrow | — |
| 2 | [Image tools](2026-12-17-02-image-tools.md) | Resize, Compress, Remove private info, Rotate & flip, `/image` page | 1 |
| 3 | [Compress anything](2026-12-17-03-compress.md) | `/compress`: images, PDFs, Office files and EPUBs in one batch, savings shown | 1, 2 |
| 4 | [Page placer + Sign + Crop](2026-12-17-04-sign.md) | Box placement on a page, Sign PDF, Crop image | 1, 2 |
| 5 | [Redact](2026-12-17-05-redact.md) | True redaction with marked boxes and find-and-redact | 4 |
| 6 | [Fill forms](2026-12-17-06-fill-forms.md) | Fill and optionally lock PDF form fields | 1, 4 |
| 7 | [Compare](2026-12-17-07-compare.md) | `/compare`: word diff and visual diff of two PDFs | 1, 4 |
| 8 | [AI image tools](2026-12-17-08-ai-image-tools.md) | Remove background, Upscale 2×/4×, on device | 1, 2 |

## Requirements (what "done" means)

1. **Nothing leaves the device.** No new network origins. Every engine file and model is served from
   `/wasm/…` on our own origin. `connect-src 'self' blob: data:` stays as it is in `frontend/vercel.json`.
2. **Big downloads are asked for first.** Anything over 10 MB goes through the existing ask-first
   download (`EngineDownload`, `convert/assets.ts`) and is cached for offline use.
3. **Every tool works with a keyboard and a screen reader.** `expectNoSeriousA11y` passes on every new
   page and panel. Every control has an accessible name. Nothing needs a drag.
4. **Phones are first-class.** Every tool works in the `webkit-iphone` Playwright project unless its plan
   says otherwise, and says why.
5. **Honest copy.** When a tool changes or loses something (redacted pages become images, signatures are
   visual only, a file came out no smaller), the UI says so in one plain sentence.
6. **Batch by default.** Every tool that makes sense for many files takes many files and returns a zip
   through the existing "Download all" button.

## Decisions taken (the owner can change these before building)

| Question | Decision | Where it matters |
| --- | --- | --- |
| Phone tab bar | 4 tabs: **Convert · Tools · Formats · Privacy**. "Tools" opens a hub at `/tools`. The old `/tools → /formats` redirect in `vercel.json` is removed. | Plan 1 |
| Remember the signature | Offered as a checkbox, **off** by default, saved in `localStorage` key `burrow-signature`, with a "Forget saved signature" button | Plan 4 |
| Fill forms: lock the answers | Toggle **off** by default (fields stay editable) | Plan 6 |
| Background removal model | **ISNet general-use**, the rembg release copy (Apache-2.0 weights), 178,648,008 bytes (about 164 MB compressed), `sha256 60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a` | Plan 8 |
| Upscaling model | **Real-ESRGAN general-x4v3** (BSD-3-Clause), 4,867,416 bytes, `sha256 aaa2b465d2258bdcc30d51076bc358da00d1595d2fa05697979e782f97de325a` | Plan 8 |
| AI runtime | `onnxruntime-web@1.31.1` (MIT), WebGPU build with automatic WASM fallback; its 28.7 MB `ort-wasm-simd-threaded.asyncify.wasm` goes through the ask-first download | Plan 8 |

## Not doing this round (and why)

- **"Zip it" for files that can't be compressed**: re-zipping a JPG or MP4 saves nothing; the compress page names them instead.
- **Video and audio**: not picked. ffmpeg.wasm would slot into plan 3's compress page later.
- **Phone-to-laptop transfer**: it needs a signalling server, which breaks `connect-src 'self'`.
- **Certificate-based digital signatures**: they need user certificates and a trust chain. Sign says it is a visual signature.
- **Compare report export**: the result is on screen. Printing the page works.
- **Page alignment by text similarity in Compare**: pages are compared by number. That is a marked shortcut in plan 7.

## Conventions every plan uses

- Paths are relative to `frontend/` unless they start with `docs/` or `.github/`.
- Unit test: `npx vitest run <file>`. Typecheck: `npm run typecheck`. Browser test, one project:
  `npx playwright test <spec> --project=chromium-desktop` (this builds the app in test mode first, takes
  about 2 minutes, and reuses a running server on port 4173 if there is one).
- Commit messages are one plain-English line. **No `Co-Authored-By` trailer and no Claude attribution**
  (the owner's rule).
- Engine code runs in a Web Worker (`src/convert/worker.ts` loads `src/engines/<id>/index.ts`). Engine
  code must not touch `document` or `window`. UI code must not import engine `index.ts` files, only their
  `pairs.ts`.
- New PDF-side actions that the UI needs but the user never picks directly (`thumbnails` is the existing
  example) are handled in the engine's `action()` switch but are **not** listed in `ACTIONS`.
