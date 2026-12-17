import { Link } from 'react-router';
import { ArrowRight, BookOpen, Braces, FileText, Image, PenLine, Plane, ShieldCheck, Smartphone, FileType, type LucideIcon } from 'lucide-react';
import { Converter } from '../converter/Converter';
import { findPair } from '../convert/pairs';
import { Seo } from '../layout/Seo';
import { SearchBox } from '../search/SearchBox';
import { PairLink } from './PairLink';
import { IconTile, ToolGrid } from './ToolGrid';

const SHOWCASE: [LucideIcon, string, string, [string, string][]][] = [
  [Image, 'Photos and images', 'iPhone photos, camera RAW, web images and icons.', [['heic', 'jpg'], ['png', 'webp'], ['dng', 'jpg']]],
  [FileText, 'Office documents', 'Word, Excel and PowerPoint, layout intact.', [['docx', 'pdf'], ['xlsx', 'pdf'], ['pptx', 'pdf']]],
  [FileType, 'PDF', 'Pages as images, editable text, photos into one PDF.', [['pdf', 'jpg'], ['pdf', 'docx'], ['jpg', 'pdf']]],
  [PenLine, 'Writing and markup', 'Markdown, HTML, LaTeX, notebooks and more.', [['md', 'docx'], ['docx', 'md'], ['ipynb', 'html']]],
  [Braces, 'Data and spreadsheets', 'Tables and structured data in every common shape.', [['csv', 'xlsx'], ['json', 'csv'], ['yaml', 'json']]],
  [BookOpen, 'E-books', 'EPUB and FictionBook to and from documents.', [['epub', 'docx'], ['docx', 'epub'], ['fb2', 'epub']]],
];

const WHY: [LucideIcon, string, string][] = [
  [ShieldCheck, 'Never uploaded', 'Files are converted inside your browser. Burrow has no server that could receive them.'],
  [Plane, 'Works offline', 'Once a converter has loaded, it keeps working in airplane mode.'],
  [Smartphone, 'Install it like an app', "On iPhone, tap Share, then Add to Home Screen. Elsewhere, use Install in your browser's menu."],
];

const FAQ: [string, string][] = [
  ['Is it free?', 'Yes. There are no accounts, limits on how often you convert, or watermarks.'],
  ['Is it private?', 'Your files never leave your device. Every conversion runs inside your browser, and the page is not allowed to send data to any other website.'],
  ['How big can files be?', 'Most conversions accept up to 50–200 MB per file, shown before you start. Phones have less memory than computers, so very large documents work best on a computer.'],
  ['Why is there a one-time download for Office files?', 'Word, Excel and PowerPoint conversions use LibreOffice, a full office suite that runs inside your browser. It is about 77 MB, so Burrow asks first and then keeps it on your device for next time.'],
  ['Does it work offline?', 'Yes. Once a converter has loaded, it keeps working without a connection, even in airplane mode.'],
  ["What isn't supported yet?", 'Video and audio, scanned-text recognition (OCR), and editing a PDF\'s text in place. Converting a PDF to Word keeps text, headings, lists and images, but not the exact page layout.'],
];

const moreLink = 'inline-flex h-11 items-center gap-1.5 rounded-full px-3 font-semibold text-mulberry-600 hover:bg-thread';

function SectionHead({ id, title, to, more }: { id: string; title: string; to?: string; more?: string }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
      <h2 id={id} className="text-title">{title}</h2>
      {to && <Link to={to} className={moreLink}>{more} <ArrowRight className="size-4" aria-hidden /></Link>}
    </div>
  );
}

export default function Home() {
  return (
    <main className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 md:pt-14">
      <Seo title="Burrow" description="Convert photos, PDFs, Office documents, e-books and data files privately in your browser. Nothing is uploaded." canonical="/" />
      <div className="mb-8 max-w-3xl md:mb-10">
        <h1 className="text-display">Turn any file into the one you need.</h1>
        <p className="mt-5 max-w-[34rem] text-lead text-ink-soft">Everything happens on your device. Your files are never uploaded.</p>
      </div>
      <Converter />

      <section aria-label="Find a conversion" className="mt-10 max-w-2xl">
        <SearchBox />
      </section>

      <section aria-labelledby="pdf" className="mt-16 md:mt-24">
        <SectionHead id="pdf" title="PDF tools" to="/pdf" more="All PDF tools" />
        <ToolGrid page="pdf" />
      </section>

      <section aria-labelledby="what" className="mt-16 md:mt-24">
        <SectionHead id="what" title="Popular conversions" to="/formats" more="All formats" />
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SHOWCASE.map(([icon, title, blurb, links]) => (
            <li key={title} className="flex flex-col gap-4 rounded-[1.25rem] border border-thread bg-surface p-4">
              <div className="flex items-center gap-4">
                <IconTile icon={icon} />
                <div className="min-w-0">
                  <h3 className="text-lg leading-tight">{title}</h3>
                  <p className="text-[0.95rem] leading-snug text-ink-soft">{blurb}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {links.filter(([f, t]) => findPair(f, t)).map(([f, t]) => <PairLink key={f + t} from={f} to={t} />)}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="why" className="mt-16 md:mt-24">
        <h2 id="why" className="sr-only">Why Burrow</h2>
        <ul className="grid gap-x-8 gap-y-6 border-y border-thread py-8 md:grid-cols-3">
          {WHY.map(([icon, title, text]) => (
            <li key={title} className="flex gap-4">
              <IconTile icon={icon} className="bg-transparent text-mulberry-600 ring-1 ring-thread" />
              <div>
                <h3 className="text-lg leading-tight">{title}</h3>
                <p className="mt-1 text-[0.95rem] text-ink-soft">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="faq" className="mt-16 max-w-3xl pb-8 md:mt-24">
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
