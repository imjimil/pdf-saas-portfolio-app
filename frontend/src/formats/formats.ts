export type Family =
  | 'document'
  | 'office'
  | 'pdf'
  | 'image'
  | 'raw'
  | 'vector'
  | 'data'
  | 'spreadsheet'
  | 'ebook';

export interface Format {
  id: string;
  label: string;
  ext: string[];
  mime: string;
  family: Family;
  blurb: string;
  /** Magic-byte type this format is wrapped in (zip, cfb, tif). The extension decides between siblings. */
  container?: string;
}

export const FAMILY_LABELS: Record<Family, string> = {
  document: 'Documents',
  office: 'Office',
  pdf: 'PDF',
  image: 'Images',
  raw: 'Camera RAW',
  vector: 'Vector',
  data: 'Data',
  spreadsheet: 'Spreadsheets',
  ebook: 'E-books',
};

type Def = [id: string, label: string, family: Family, mime: string, blurb: string, ext?: string[], container?: string];

const DEFS: Def[] = [
  ['pdf', 'PDF', 'pdf', 'application/pdf', 'Portable Document Format'],

  // Images
  ['jpg', 'JPG', 'image', 'image/jpeg', 'The most common photo format', ['jpg', 'jpeg', 'jpe', 'jfif']],
  ['png', 'PNG', 'image', 'image/png', 'Lossless, supports transparency'],
  ['webp', 'WebP', 'image', 'image/webp', 'Small web images from Google'],
  ['avif', 'AVIF', 'image', 'image/avif', 'Next-generation web images'],
  ['heic', 'HEIC', 'image', 'image/heic', 'iPhone and iPad photos', ['heic', 'heif']],
  ['jxl', 'JPEG XL', 'image', 'image/jxl', 'High-quality successor to JPG'],
  ['gif', 'GIF', 'image', 'image/gif', 'Simple animations and graphics'],
  ['tiff', 'TIFF', 'image', 'image/tiff', 'Print and scanning', ['tif', 'tiff']],
  ['bmp', 'BMP', 'image', 'image/bmp', 'Uncompressed Windows bitmap'],
  ['ico', 'ICO', 'image', 'image/x-icon', 'Windows and website icons'],
  ['tga', 'TGA', 'image', 'image/x-tga', 'Games and 3D textures'],
  ['psd', 'PSD', 'image', 'image/vnd.adobe.photoshop', 'Photoshop document (flattened)'],
  ['qoi', 'QOI', 'image', 'image/qoi', 'Quite OK Image, fast lossless'],
  ['jp2', 'JPEG 2000', 'image', 'image/jp2', 'Archival and medical imaging', ['jp2', 'j2k', 'jpf']],
  ['exr', 'OpenEXR', 'image', 'image/x-exr', 'High dynamic range for VFX'],
  ['hdr', 'Radiance HDR', 'image', 'image/vnd.radiance', 'High dynamic range environment maps'],
  ['dds', 'DDS', 'image', 'image/vnd-ms.dds', 'DirectX game textures'],
  ['pcx', 'PCX', 'image', 'image/x-pcx', 'Legacy PC Paintbrush'],
  ['ppm', 'PPM', 'image', 'image/x-portable-pixmap', 'Netpbm pixel map', ['ppm', 'pnm', 'pgm', 'pbm']],
  ['xcf', 'XCF', 'image', 'image/x-xcf', 'GIMP image (flattened)'],
  ['svg', 'SVG', 'vector', 'image/svg+xml', 'Scalable vector graphics'],

  // Camera RAW (TIFF-based ones share the tif container)
  ['dng', 'DNG', 'raw', 'image/x-adobe-dng', 'Adobe digital negative', undefined, 'tif'],
  ['cr2', 'CR2', 'raw', 'image/x-canon-cr2', 'Canon RAW'],
  ['cr3', 'CR3', 'raw', 'image/x-canon-cr3', 'Canon RAW (newer cameras)'],
  ['nef', 'NEF', 'raw', 'image/x-nikon-nef', 'Nikon RAW', undefined, 'tif'],
  ['arw', 'ARW', 'raw', 'image/x-sony-arw', 'Sony RAW', undefined, 'tif'],
  ['orf', 'ORF', 'raw', 'image/x-olympus-orf', 'Olympus / OM System RAW'],
  ['raf', 'RAF', 'raw', 'image/x-fuji-raf', 'Fujifilm RAW'],
  ['rw2', 'RW2', 'raw', 'image/x-panasonic-rw2', 'Panasonic RAW'],
  ['pef', 'PEF', 'raw', 'image/x-pentax-pef', 'Pentax RAW', undefined, 'tif'],
  ['srw', 'SRW', 'raw', 'image/x-samsung-srw', 'Samsung RAW', undefined, 'tif'],

  // Office
  ['docx', 'Word', 'office', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'Microsoft Word document', undefined, 'zip'],
  ['doc', 'Word 97–2003', 'office', 'application/msword', 'Older Microsoft Word document', undefined, 'cfb'],
  ['odt', 'ODT', 'office', 'application/vnd.oasis.opendocument.text', 'LibreOffice / OpenDocument text', undefined, 'zip'],
  ['rtf', 'RTF', 'office', 'application/rtf', 'Rich Text Format'],
  ['xlsx', 'Excel', 'spreadsheet', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Microsoft Excel workbook', undefined, 'zip'],
  ['xls', 'Excel 97–2003', 'spreadsheet', 'application/vnd.ms-excel', 'Older Microsoft Excel workbook', undefined, 'cfb'],
  ['ods', 'ODS', 'spreadsheet', 'application/vnd.oasis.opendocument.spreadsheet', 'LibreOffice / OpenDocument spreadsheet', undefined, 'zip'],
  ['pptx', 'PowerPoint', 'office', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'Microsoft PowerPoint deck', undefined, 'zip'],
  ['ppt', 'PowerPoint 97–2003', 'office', 'application/vnd.ms-powerpoint', 'Older Microsoft PowerPoint deck', undefined, 'cfb'],
  ['odp', 'ODP', 'office', 'application/vnd.oasis.opendocument.presentation', 'LibreOffice / OpenDocument presentation', undefined, 'zip'],

  // Documents (text markup)
  ['md', 'Markdown', 'document', 'text/markdown', 'Plain-text formatting for notes and docs', ['md', 'markdown']],
  ['html', 'HTML', 'document', 'text/html', 'Web page', ['html', 'htm']],
  ['txt', 'Plain text', 'document', 'text/plain', 'Text with no formatting', ['txt', 'text']],
  ['latex', 'LaTeX', 'document', 'application/x-latex', 'Scientific and academic typesetting', ['tex', 'latex']],
  ['rst', 'reStructuredText', 'document', 'text/x-rst', 'Python documentation markup'],
  ['org', 'Org', 'document', 'text/x-org', 'Emacs Org mode'],
  ['asciidoc', 'AsciiDoc', 'document', 'text/x-asciidoc', 'Technical documentation markup', ['adoc', 'asciidoc']],
  ['typst', 'Typst', 'document', 'text/x-typst', 'Modern typesetting markup', ['typ']],
  ['ipynb', 'Jupyter Notebook', 'document', 'application/x-ipynb+json', 'Data science notebooks'],
  ['mediawiki', 'MediaWiki', 'document', 'text/x-wiki', 'Wikipedia markup', ['wiki', 'mediawiki']],
  ['textile', 'Textile', 'document', 'text/x-textile', 'Lightweight web markup'],
  ['docbook', 'DocBook', 'document', 'application/docbook+xml', 'XML technical documentation', ['dbk', 'docbook']],
  ['opml', 'OPML', 'document', 'text/x-opml', 'Outlines and feed lists'],
  ['epub', 'EPUB', 'ebook', 'application/epub+zip', 'E-book for Apple Books, Kobo and more', undefined, 'zip'],
  ['fb2', 'FictionBook', 'ebook', 'application/x-fictionbook+xml', 'E-book popular in Eastern Europe'],

  // Data
  ['csv', 'CSV', 'data', 'text/csv', 'Comma-separated values'],
  ['tsv', 'TSV', 'data', 'text/tab-separated-values', 'Tab-separated values', ['tsv', 'tab']],
  ['json', 'JSON', 'data', 'application/json', 'Structured data for apps and APIs'],
  ['ndjson', 'NDJSON', 'data', 'application/x-ndjson', 'One JSON record per line', ['ndjson', 'jsonl']],
  ['xml', 'XML', 'data', 'application/xml', 'Structured markup data'],
  ['yaml', 'YAML', 'data', 'application/yaml', 'Config files and data', ['yaml', 'yml']],
  ['toml', 'TOML', 'data', 'application/toml', 'Config files'],
  ['sql', 'SQL', 'data', 'application/sql', 'Database insert statements'],
];

export const FORMATS: Record<string, Format> = Object.fromEntries(
  DEFS.map(([id, label, family, mime, blurb, ext, container]) => [
    id,
    { id, label, family, mime, blurb, ext: ext ?? [id], container },
  ]),
);

const BY_EXT = new Map(Object.values(FORMATS).flatMap((f) => f.ext.map((e) => [e, f] as const)));

export function formatByExt(ext: string): Format | undefined {
  return BY_EXT.get(ext.toLowerCase().replace(/^\./, ''));
}

/** `.heic` style display string. */
export const dotExt = (id: string) => `.${FORMATS[id]?.ext[0] ?? id}`;
