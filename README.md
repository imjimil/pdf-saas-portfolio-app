<p align="center">
  <a href="https://mypdftools-wine.vercel.app">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.svg">
      <img src="docs/assets/logo-light.svg" alt="Burrow" width="300">
    </picture>
  </a>
</p>

<h3 align="center">Turn any file into the one you need.<br>It never leaves your device.</h3>

<p align="center">
  <a href="https://github.com/imjimil/pdf-saas-portfolio-app/actions/workflows/ci.yml"><img src="https://github.com/imjimil/pdf-saas-portfolio-app/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--or--later-2A0F28" alt="License: GPL-3.0-or-later"></a>
  <img src="https://img.shields.io/badge/conversions-1%2C010-F4B23E" alt="1,010 conversions">
  <img src="https://img.shields.io/badge/uploads-0%20bytes-2F7D5B" alt="0 bytes uploaded">
  <img src="https://img.shields.io/badge/works-offline-6B2A63" alt="Works offline">
</p>

<p align="center">
  <a href="https://mypdftools-wine.vercel.app"><b>Open Burrow</b></a> ·
  <a href="#features">Features</a> ·
  <a href="#privacy-model">Privacy model</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#development">Development</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/desktop-dark.png">
    <img src="docs/assets/desktop-light.png" alt="Burrow's home page: a drop zone for files under the headline 'Turn any file into the one you need.'" width="820">
  </picture>
</p>

---

Most online converters work by uploading your file to someone else's computer. **Burrow brings the converter to
your file instead.** Real engines (LibreOffice, pandoc, ImageMagick, PDF.js, pdf-lib, SheetJS) are compiled to
WebAssembly and run in your browser tab. There is no server that receives files, no account and no analytics.
It installs as an app and keeps working with the network off.

|  | Burrow | Typical online converter |
| --- | :---: | :---: |
| Your file leaves your device | **Never** | Every time |
| Account or email | **None** | Often |
| Works offline | **Yes** | No |
| Ads and trackers | **None** | Usually |
| Source code you can read | **GPL-3.0** | Rarely |

## Features

- 🔁 **1,010 conversions between 65 formats**: documents, Office, PDF, images, camera RAW, vector, data, spreadsheets and e-books.
- 📄 **8 PDF tools**: merge, split, organize pages, compress, add a password (AES-256), remove a password, watermark, page numbers.
- 🧠 **Real engines, not approximations**: LibreOffice for Office files, pandoc for documents, ImageMagick for images and RAW.
- 📦 **Batch in, zip out**: drop a folder's worth of files and download them one by one or as a single zip.
- 📱 **Installable app**: a PWA that works offline, takes photos straight from the camera and, on Android, receives files from the share sheet.
- ⌨️ **Fast to use**: drop, paste or press ⌘/Ctrl+O. Search any pair, for example "heic to jpg".
- 🌗 **Light and dark**, keyboard-friendly, and accessibility-checked in the browser tests.

<p align="center">
  <img src="docs/assets/phone-light.png" alt="Burrow on a phone, light theme" width="260">
  &nbsp;&nbsp;
  <img src="docs/assets/phone-dark.png" alt="Burrow on a phone, dark theme" width="260">
</p>

## Privacy model

Privacy here is a property of the architecture, not a promise in a policy.

- **No upload path exists.** The app is static files; conversion happens in Web Workers on the device.
- **The browser enforces it.** The page's Content-Security-Policy allows connections to its own origin
  only (`connect-src 'self' blob: data:`), so even a bug could not send a file elsewhere.
  `'unsafe-eval'` is allowed only for LibreOffice's own files (`/wasm/*`, `/office-host.html`), which
  need it for their generated bindings; the app page never gets it.
- **You can check.** The Privacy page lists every request the tab has made, from the browser's own
  Resource Timing records.
- **Large engines are asked for.** The Office engine (77 MB) downloads only after you agree, then stays in
  Cache Storage on the device.

## How it works

```mermaid
flowchart LR
  F[Your file] --> D[Magic-byte detection]
  D --> P{Pair registry}
  P -->|images, RAW| IM[ImageMagick worker]
  P -->|documents, e-books| PD[pandoc worker]
  P -->|PDF| PDF[PDF.js + pdf-lib worker]
  P -->|data, spreadsheets| DT[SheetJS worker]
  P -->|Word, Excel, PowerPoint| LO[LibreOffice in a sandboxed frame]
  IM & PD & PDF & DT & LO --> O[New file, saved on your device]
```

Each engine runs in its own worker with a job queue, and cancelling a job terminates its worker. Pairs
that no single engine covers go in two steps (for example Markdown → DOCX → PDF). Engines are
downloaded in gzipped chunks the first time they're needed and cached on the device.

| Part | Where |
| --- | --- |
| Format registry and magic-byte detection | `frontend/src/formats/` |
| Pairs, PDF tools and two-step (`via`) pairs | `frontend/src/convert/pairs.ts`, `frontend/src/engines/*/pairs.ts` |
| One worker per engine, queued jobs, cancel = terminate | `frontend/src/convert/runner.ts`, `worker.ts` |
| LibreOffice in a hidden same-origin frame with its own CSP | `frontend/office-host.html`, `frontend/src/convert/host.ts` |
| Chunked, gzipped engine downloads cached on the device | `frontend/scripts/copy-assets.mjs`, `frontend/src/convert/assets.ts` |
| Security headers (one source for production, dev and tests) | `frontend/vercel.json` |

### Built with

| Layer | Tools |
| --- | --- |
| Engines | [LibreOffice](https://www.libreoffice.org) · [pandoc](https://pandoc.org) · [ImageMagick](https://imagemagick.org) · [PDF.js](https://mozilla.github.io/pdf.js/) · [pdf-lib](https://pdf-lib.js.org) · [SheetJS](https://sheetjs.com) |
| App | React 19 · React Router · Tailwind CSS 4 · Motion · TypeScript |
| Platform | Vite · vite-plugin-pwa (Workbox) · Web Workers · WebAssembly · Vercel (static) |
| Quality | Vitest · Playwright (Chromium, iPhone and iPad WebKit) · axe-core · GitHub Actions |

## Supported formats

<details>
<summary><b>See every format and what it converts to</b></summary>

<!-- formats:start (generated by frontend/scripts/formats-table.mjs) -->
**1,010 conversions** between 65 formats, plus 8 PDF tools.
The pair-matrix test runs 866 of them on every change (camera RAW formats other than DNG are checked into JPG, PNG and PDF; DNG into everything) and validates each output.

| From | Format | Converts to |
| --- | --- | --- |
| **Documents** | | |
| .md | Markdown | .html .docx .odt .rtf .epub .latex .rst .org .asciidoc .typst .ipynb .txt .mediawiki .textile .docbook .fb2 .pptx .pdf |
| .html | HTML | .csv .tsv .json .ndjson .xlsx .xls .ods .sql .md .docx .odt .rtf .epub .latex .rst .org .asciidoc .typst .ipynb .txt .mediawiki .textile .docbook .fb2 .pptx .pdf |
| .txt | Plain text | .md .html .docx .odt .rtf .epub .latex .rst .org .asciidoc .typst .ipynb .mediawiki .textile .docbook .fb2 .pptx .pdf |
| .latex | LaTeX | .md .html .docx .odt .rtf .epub .rst .org .asciidoc .typst .ipynb .txt .mediawiki .textile .docbook .fb2 .pptx |
| .rst | reStructuredText | .md .html .docx .odt .rtf .epub .latex .org .asciidoc .typst .ipynb .txt .mediawiki .textile .docbook .fb2 .pptx |
| .org | Org | .md .html .docx .odt .rtf .epub .latex .rst .asciidoc .typst .ipynb .txt .mediawiki .textile .docbook .fb2 .pptx |
| .asciidoc | AsciiDoc | .md .html .docx .odt .rtf .epub .latex .rst .org .typst .ipynb .txt .mediawiki .textile .docbook .fb2 .pptx |
| .typst | Typst | .md .html .docx .odt .rtf .epub .latex .rst .org .asciidoc .ipynb .txt .mediawiki .textile .docbook .fb2 .pptx |
| .ipynb | Jupyter Notebook | .md .html .docx .odt .rtf .epub .latex .rst .org .asciidoc .typst .txt .mediawiki .textile .docbook .fb2 .pptx |
| .mediawiki | MediaWiki | .md .html .docx .odt .rtf .epub .latex .rst .org .asciidoc .typst .ipynb .txt .textile .docbook .fb2 .pptx |
| .textile | Textile | .md .html .docx .odt .rtf .epub .latex .rst .org .asciidoc .typst .ipynb .txt .mediawiki .docbook .fb2 .pptx |
| .docbook | DocBook | .md .html .docx .odt .rtf .epub .latex .rst .org .asciidoc .typst .ipynb .txt .mediawiki .textile .fb2 .pptx |
| .opml | OPML | .md .html .docx .odt .rtf .epub .latex .rst .org .asciidoc .typst .ipynb .txt .mediawiki .textile .docbook .fb2 .pptx |
| **Office** | | |
| .docx | Word | .md .html .epub .latex .rst .org .asciidoc .typst .ipynb .txt .mediawiki .textile .docbook .fb2 .pptx .pdf .doc .odt .rtf |
| .doc | Word 97–2003 | .pdf .docx .odt .rtf |
| .odt | ODT | .md .html .epub .latex .rst .org .asciidoc .typst .ipynb .txt .mediawiki .textile .docbook .fb2 .pptx .pdf .doc .docx .rtf |
| .rtf | RTF | .md .html .epub .latex .rst .org .asciidoc .typst .ipynb .txt .mediawiki .textile .docbook .fb2 .pptx .pdf .doc .docx .odt |
| .pptx | PowerPoint | .pdf .ppt .odp |
| .ppt | PowerPoint 97–2003 | .pdf .pptx .odp |
| .odp | ODP | .pdf .ppt .pptx |
| **PDF** | | |
| .pdf | PDF | .docx .epub .md .html .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .jpg .png .txt |
| **Images** | | |
| .jpg | JPG | .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .png | PNG | .jpg .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .webp | WebP | .jpg .png .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .avif | AVIF | .jpg .png .webp .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .heic | HEIC | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .jxl | JPEG XL | .jpg .png .webp .avif .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .gif | GIF | .jpg .png .webp .avif .jxl .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .tiff | TIFF | .jpg .png .webp .avif .jxl .gif .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .bmp | BMP | .jpg .png .webp .avif .jxl .gif .tiff .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .ico | ICO | .jpg .png .webp .avif .jxl .gif .tiff .bmp .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .tga | TGA | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .psd | PSD | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .qoi | QOI | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .jp2 | JPEG 2000 | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .exr .hdr .dds .pcx .ppm .pdf |
| .exr | OpenEXR | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .hdr .dds .pcx .ppm .pdf |
| .hdr | Radiance HDR | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .dds .pcx .ppm .pdf |
| .dds | DDS | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .pcx .ppm .pdf |
| .pcx | PCX | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .ppm .pdf |
| .ppm | PPM | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .pdf |
| .xcf | XCF | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| **Camera RAW** | | |
| .dng | DNG | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .cr2 | CR2 | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .cr3 | CR3 | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .nef | NEF | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .arw | ARW | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .orf | ORF | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .raf | RAF | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .rw2 | RW2 | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .pef | PEF | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| .srw | SRW | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| **Vector** | | |
| .svg | SVG | .jpg .png .webp .avif .jxl .gif .tiff .bmp .ico .tga .psd .qoi .jp2 .exr .hdr .dds .pcx .ppm .pdf |
| **Data** | | |
| .csv | CSV | .tsv .json .ndjson .xlsx .xls .ods .html .md .sql .pdf |
| .tsv | TSV | .csv .json .ndjson .xlsx .xls .ods .html .md .sql |
| .json | JSON | .csv .tsv .ndjson .xlsx .xls .ods .html .md .sql .yaml .toml .xml |
| .ndjson | NDJSON | .csv .tsv .json .xlsx .xls .ods .html .md .sql |
| .xml | XML | .json .yaml .toml |
| .yaml | YAML | .json .toml .xml |
| .toml | TOML | .json .yaml .xml |
| **Spreadsheets** | | |
| .xlsx | Excel | .csv .tsv .json .ndjson .html .md .sql .pdf .xls .ods |
| .xls | Excel 97–2003 | .csv .tsv .json .ndjson .html .md .sql .pdf .xlsx .ods |
| .ods | ODS | .csv .tsv .json .ndjson .html .md .sql .pdf .xls .xlsx |
| **E-books** | | |
| .epub | EPUB | .md .html .docx .odt .rtf .latex .rst .org .asciidoc .typst .ipynb .txt .mediawiki .textile .docbook .fb2 .pptx |
| .fb2 | FictionBook | .md .html .docx .odt .rtf .epub .latex .rst .org .asciidoc .typst .ipynb .txt .mediawiki .textile .docbook .pptx |
<!-- formats:end -->

</details>

## Development

Requires Node 24.

```bash
cd frontend
npm install
npm run dev            # http://localhost:3000
npm test               # unit tests (Vitest)
npm run e2e            # browser tests: Chromium, iPhone and iPad WebKit (builds in test mode first)
npm run fixtures       # (re)make tests/fixtures; camera RAW samples are downloaded and sha256-checked
npm run formats-table  # regenerate the formats table above from the registry
```

### Testing

`tests/e2e/matrix.spec.ts` runs every conversion through the real engines and validates each output
(magic bytes, a real parse for text formats, the marker file inside zip containers). Test builds
(`vite build --mode test`) expose `window.__burrow` for it; production builds don't include it.

### Deploying

Burrow is a static site. Deploy `frontend/` to Vercel (or any host that can send the headers in
`frontend/vercel.json`); `VITE_SITE_URL` sets canonical URLs.

## Contributing

Issues and pull requests are welcome. To add a format, register it in `frontend/src/formats/formats.ts`,
add its pairs to the engine that handles it in `frontend/src/engines/<engine>/pairs.ts`, then run
`npm test`, `npm run e2e` and `npm run formats-table`.

## Acknowledgements

Burrow stands on the shoulders of the open-source projects above; thank you to everyone who maintains
them. Camera RAW test samples are CC0 from [raw.pixls.us](https://raw.pixls.us); the XCF sample is a GIMP
test file (GPL-3.0-or-later).

The on-device AI tools use [onnxruntime-web](https://github.com/microsoft/onnxruntime) (MIT), the ISNet
general-use model (Apache-2.0, Xuebin Qin et al.) for removing backgrounds, and
[Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) general-x4v3 (BSD-3-Clause, Xintao Wang et al.) for upscaling.

## License

[GPL-3.0-or-later](LICENSE), because Burrow bundles pandoc, which is GPL.
