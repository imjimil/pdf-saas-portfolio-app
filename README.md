# Cocoon

Turn any file into the one you need. It never leaves your device.

Cocoon is a file converter that runs entirely in your browser. Photos, camera RAW, PDFs, Word, Excel and
PowerPoint, e-books, markup and data files are converted by real engines (LibreOffice, pandoc,
ImageMagick, PDF.js, pdf-lib, SheetJS) compiled to WebAssembly. There is no server that receives files,
no account, no analytics. It installs as an app and works offline.

## Privacy model

- **No upload path exists.** The app is static files; conversion happens in Web Workers on the device.
- **The browser enforces it.** The page's Content-Security-Policy allows connections to its own origin
only (`connect-src 'self' blob: data:`), so even a bug could not send a file elsewhere.
`'unsafe-eval'` is allowed only for LibreOffice's own files (`/wasm/*`, `/office-host.html`), which
need it for their generated bindings; the app page never gets it.
- **You can check.** The Privacy page lists every request the tab has made, from the browser's own
Resource Timing records.
- **Large engines are asked for.** The Office engine (77 MB) downloads only after you agree, then stays in
Cache Storage on the device.

## Supported formats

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

## How it works

| Part | Where |
| --- | --- |
| Format registry and magic-byte detection | `frontend/src/formats/` |
| Pairs, PDF tools and two-step (`via`) pairs | `frontend/src/convert/pairs.ts`, `frontend/src/engines/*/pairs.ts` |
| One worker per engine, queued jobs, cancel = terminate | `frontend/src/convert/runner.ts`, `worker.ts` |
| LibreOffice in a hidden same-origin frame with its own CSP | `frontend/office-host.html`, `frontend/src/convert/host.ts` |
| Chunked, gzipped engine downloads cached on the device | `frontend/scripts/copy-assets.mjs`, `frontend/src/convert/assets.ts` |
| Security headers (one source for production, dev and tests) | `frontend/vercel.json` |

## Development

```bash
cd frontend
npm install
npm run dev            # http://localhost:3000
npm test               # unit tests (Vitest)
npm run e2e            # browser tests: Chromium, iPhone and iPad WebKit (builds in test mode first)
npm run fixtures       # (re)make tests/fixtures; camera RAW samples are downloaded and sha256-checked
npm run formats-table  # regenerate the table above from the registry
```

`tests/e2e/matrix.spec.ts` runs every conversion through the real engines and validates each output
(magic bytes, a real parse for text formats, the marker file inside zip containers). Test builds
(`vite build --mode test`) expose `window.__cocoon` for it; production builds don't include it.

Deploys as a static site on Vercel (`frontend/`); `VITE_SITE_URL` sets canonical URLs.

## License

GPL-3.0-or-later (it bundles pandoc, which is GPL). See `LICENSE`. Camera RAW test samples are CC0 from
[raw.pixls.us](https://raw.pixls.us); the XCF sample is a GIMP test file (GPL-3.0-or-later).

## For the owner: decommission the old app

The old version had accounts and a server. None of it is used now. These need doing by hand:

- [x] Shut down the Render service for the old backend.
- [x] Delete the MongoDB Atlas database (it holds old user records), then the cluster.
- [ ] Delete the Google OAuth client used for sign-in.
- [x] Revoke the SMTP credentials used for account emails.
- [ ] Rotate anything in the untracked `atlas-credentials.env`, then delete the file locally.
