import { Link } from 'react-router';
import { Plane } from 'lucide-react';
import { Converter } from '../converter/Converter';
import { ACTIONS, findPair } from '../convert/pairs';
import { NetworkPanel } from '../layout/NetworkPanel';
import { Seo } from '../layout/Seo';
import { PairLink } from './PairLink';

const SHOWCASE: [string, string, [string, string][]][] = [
  ['Photos and images', 'iPhone photos, camera RAW, web images, icons and design files.', [['heic', 'jpg'], ['png', 'webp'], ['dng', 'jpg']]],
  ['Office documents', 'Word, Excel and PowerPoint with their layout intact.', [['docx', 'pdf'], ['xlsx', 'pdf'], ['pptx', 'pdf']]],
  ['PDF', 'Pages as images, text you can edit, and photos into one PDF.', [['pdf', 'jpg'], ['pdf', 'docx'], ['jpg', 'pdf']]],
  ['Writing and markup', 'Markdown, HTML, LaTeX, notebooks and more.', [['md', 'docx'], ['docx', 'md'], ['ipynb', 'html']]],
  ['Data and spreadsheets', 'Tables and structured data in every common shape.', [['csv', 'xlsx'], ['json', 'csv'], ['yaml', 'json']]],
  ['E-books', 'EPUB and FictionBook to and from documents.', [['epub', 'docx'], ['docx', 'epub'], ['fb2', 'epub']]],
];

const FAQ: [string, string][] = [
  ['Is it free?', 'Yes. There are no accounts, limits on how often you convert, or watermarks.'],
  ['Is it private?', 'Your files never leave your device. Every conversion runs inside your browser, and the page is not allowed to send data to any other website. You can check what it downloads on the privacy page.'],
  ['How big can files be?', 'Most conversions accept up to 50–200 MB per file, shown before you start. Phones have less memory than computers, so very large documents work best on a computer.'],
  ['Why is there a one-time download for Office files?', 'Word, Excel and PowerPoint conversions use LibreOffice, a full office suite that runs inside your browser. It is about 77 MB, so Cocoon asks first and then keeps it on your device for next time.'],
  ['Does it work offline?', 'Yes. Once a converter has loaded, it keeps working without a connection, even in airplane mode.'],
  ["What isn't supported yet?", 'Video and audio, scanned-text recognition (OCR), and editing a PDF\'s text in place. Converting a PDF to Word keeps text, headings, lists and images, but not the exact page layout.'],
];

export default function Home() {
  return (
    <main className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 md:pt-14">
      <Seo title="Cocoon" description="Convert photos, PDFs, Office documents, e-books and data files privately in your browser. Nothing is uploaded." canonical="/" />
      <div className="mb-8 max-w-3xl md:mb-12">
        <h1 className="text-display">Turn any file into the one you need.</h1>
        <p className="mt-4 max-w-xl text-lg text-ink-soft md:text-xl">Everything happens on your device. Your files are never uploaded — it even works in airplane mode.</p>
      </div>
      <Converter />

      <section aria-labelledby="what" className="mt-20 md:mt-28">
        <h2 id="what" className="text-title">What it converts</h2>
        <ul className="mt-6 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {SHOWCASE.map(([title, blurb, links]) => (
            <li key={title}>
              <h3 className="text-xl">{title}</h3>
              <p className="mt-1 text-ink-soft">{blurb}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {links.filter(([f, t]) => findPair(f, t)).map(([f, t]) => <PairLink key={f + t} from={f} to={t} />)}
              </div>
            </li>
          ))}
        </ul>
        <Link to="/formats" className="mt-8 inline-flex h-11 items-center font-semibold text-mulberry-600 underline underline-offset-4">See all formats</Link>
      </section>

      <section aria-labelledby="airplane" className="mt-20 grid gap-8 md:mt-28 md:grid-cols-2 md:items-start">
        <div>
          <Plane className="mb-4 size-8 text-mulberry-600" aria-hidden />
          <h2 id="airplane" className="text-title">Try it in airplane mode</h2>
          <p className="mt-4 max-w-prose text-lg text-ink-soft">
            Open Cocoon, turn on airplane mode, then convert a file. It still works, because nothing needs a server.
            The panel shows everything this page has downloaded. Your files are not on the list.
          </p>
          <Link to="/privacy" className="mt-4 inline-flex h-11 items-center font-semibold text-mulberry-600 underline underline-offset-4">How Cocoon keeps files private</Link>
        </div>
        <NetworkPanel compact />
      </section>

      <section aria-labelledby="pdf" className="mt-20 md:mt-28">
        <h2 id="pdf" className="text-title">PDF tools</h2>
        <ul className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {ACTIONS.map((a) => (
            <li key={a.id}>
              <Link to={`/pdf?action=${a.id}`} className="block h-full rounded-chip border border-thread bg-surface p-4 hover:bg-thread">
                <span className="block font-semibold">{a.label}</span>
                <span className="mt-1 block text-ink-soft">{a.summary}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="install" className="mt-20 max-w-3xl md:mt-28">
        <h2 id="install" className="text-title">Keep it on your home screen</h2>
        <p className="mt-4 text-lg text-ink-soft">
          Cocoon installs like an app, opens without a browser bar and works offline. On iPhone or iPad, tap Share, then Add to Home Screen.
          On Android or a computer, use Install in your browser's menu.
        </p>
      </section>

      <section aria-labelledby="faq" className="mt-20 max-w-3xl pb-8 md:mt-28">
        <h2 id="faq" className="text-title">Questions</h2>
        <div className="mt-6 divide-y divide-thread border-y border-thread">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group py-1">
              <summary className="flex min-h-12 cursor-pointer items-center text-lg font-semibold">{q}</summary>
              <p className="pb-4 text-ink-soft">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
