import { NetworkPanel } from '../layout/NetworkPanel';
import { Seo } from '../layout/Seo';

const ENGINES: [string, string, string][] = [
  ['LibreOffice (via @matbee/libreoffice-converter)', 'Word, Excel and PowerPoint', 'MPL-2.0'],
  ['pandoc', 'Documents, markup and e-books', 'GPL-2.0-or-later'],
  ['ImageMagick (via magick-wasm)', 'Images and camera RAW', 'ImageMagick License / Apache-2.0'],
  ['PDF.js', 'Reading and rendering PDFs', 'Apache-2.0'],
  ['pdf-lib (@cantoo fork)', 'Building and editing PDFs', 'MIT'],
  ['SheetJS', 'Spreadsheets', 'Apache-2.0'],
  ['Papa Parse, js-yaml, smol-toml, fast-xml-parser', 'CSV, YAML, TOML and XML', 'MIT / BSD-3-Clause'],
  ['fflate', 'ZIP downloads', 'MIT'],
];

export default function Privacy() {
  return (
    <main className="mx-auto max-w-3xl px-4 pt-8 pb-8 sm:px-6 md:pt-14">
      <Seo title="Privacy" description="How Cocoon converts files without uploading them, and how to check for yourself." canonical="/privacy" />
      <h1 className="text-display">Your files stay on your device</h1>
      <div className="mt-6 space-y-4 text-lg text-ink-soft">
        <p>Cocoon is a website that does its work inside your browser. When you convert a file, it is read and rewritten by software running on your phone or computer. It is never sent to a server, because Cocoon has no server that receives files.</p>
        <p>There are no accounts, cookies, analytics or ads. The page's security policy only allows it to load from and talk to its own site, so even a mistake in our code couldn't send your files elsewhere: the browser would block it.</p>
        <p>The converters are large programs, so Cocoon downloads each one the first time you need it and keeps it on your device. After that, conversions work offline.</p>
      </div>
      <h2 className="mt-12 mb-4 text-title">Check it yourself</h2>
      <NetworkPanel />
      <h2 className="mt-12 text-title">The software inside</h2>
      <p className="mt-4 text-ink-soft">Cocoon is built on open-source projects. Thank you to everyone who maintains them.</p>
      <ul className="mt-4 divide-y divide-thread border-y border-thread">
        {ENGINES.map(([name, use, license]) => (
          <li key={name} className="py-3">
            <span className="block font-semibold">{name}</span>
            <span className="text-ink-soft">{use} · {license}</span>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-ink-soft">
        Because it includes GPL software, Cocoon itself is free software under the GNU General Public License, version 3 or later.
        You can read, change and share its{' '}
        <a href="https://github.com/imjimil/pdf-saas-portfolio-app" className="font-semibold text-mulberry-600 underline underline-offset-4">source code</a>.
      </p>
    </main>
  );
}
