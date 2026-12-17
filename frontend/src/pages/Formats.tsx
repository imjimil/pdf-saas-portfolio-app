import { Link } from 'react-router';
import { BookOpen, Braces, Camera, ChevronDown, FileText, FileType, Image, PenLine, PenTool, Table, type LucideIcon } from 'lucide-react';
import { FAMILY_LABELS, FORMATS, dotExt, type Family, type Format } from '../formats/formats';
import { targetsFor } from '../convert/pairs';
import { Seo } from '../layout/Seo';
import { SearchBox } from '../search/SearchBox';
import { IconTile } from './ToolGrid';

const FAMILY: Record<Family, [LucideIcon, string]> = {
  document: [PenLine, 'Notes, web pages, papers and other writing.'],
  office: [FileText, 'Word, Excel and PowerPoint, with the layout kept.'],
  pdf: [FileType, 'Pages as pictures, editable text or other documents.'],
  image: [Image, 'Photos, web images, icons and game textures.'],
  raw: [Camera, 'Straight from the camera, developed on your device.'],
  vector: [PenTool, 'Drawings that stay sharp at any size.'],
  data: [Braces, 'Structured data in every common shape.'],
  spreadsheet: [Table, 'Tables that open in any spreadsheet app.'],
  ebook: [BookOpen, 'Books for e-readers, to and from documents.'],
};

/** How many targets a card shows before "All N formats". */
const PREVIEW = 3;
/** What people most often want a file to become; the preview leads with these. */
const COMMON = ['pdf', 'jpg', 'png', 'docx', 'xlsx', 'webp', 'csv', 'json', 'md', 'html', 'txt', 'epub', 'pptx', 'svg', 'yaml', 'odt'];
const common = (id: string) => (COMMON.includes(id) ? COMMON.indexOf(id) : COMMON.length);

const chip = 'inline-flex h-11 items-center rounded-chip border border-thread bg-silk px-3.5 hover:border-mulberry-600 hover:bg-surface';

function Target({ from, to }: { from: Format; to: string }) {
  return (
    <Link to={`/convert/${from.id}-to-${to}`} className={chip}>
      <span className="ext">{dotExt(to)}</span>
      <span className="sr-only">({from.label} to {FORMATS[to]?.label})</span>
    </Link>
  );
}

/** The full list, split by kind once it mixes kinds, so a long list stays scannable. */
function TargetGroups({ from, targets }: { from: Format; targets: string[] }) {
  const groups = new Map<Family, string[]>();
  for (const t of targets) groups.set(FORMATS[t].family, [...(groups.get(FORMATS[t].family) ?? []), t]);
  return (
    <div className="mt-2 space-y-3">
      {[...groups].map(([family, list]) => (
        <div key={family}>
          {groups.size > 1 && <p className="mb-1.5 text-sm text-ink-soft">{FAMILY_LABELS[family]}</p>}
          <div className="flex flex-wrap gap-2">{list.map((t) => <Target key={t} from={from} to={t} />)}</div>
        </div>
      ))}
    </div>
  );
}

function FormatCard({ f }: { f: Format }) {
  const targets = targetsFor(f.id).map((p) => p.to);
  const more = targets.length > PREVIEW + 1;
  const named = f.label.toLowerCase() !== f.id;
  return (
    <li className="group/card rounded-[1.25rem] border border-thread bg-surface p-4 transition-colors duration-150 hover:border-mulberry-600 has-[[open]]:border-mulberry-600 sm:p-5">
      <h3 className="flex flex-wrap items-baseline gap-x-3">
        {/* The brand's type moment: extensions sit condensed and open up to full width when you reach for one. */}
        <span className="ext text-[2.125rem] leading-none sm:text-[2.5rem] tracking-[-0.03em] [font-stretch:78%] transition-[font-stretch] duration-500 ease-out-soft group-hover/card:[font-stretch:100%] group-has-[[open]]/card:[font-stretch:100%]">
          {dotExt(f.id)}
        </span>
        {named && <span className="text-lg">{f.label}</span>}
      </h3>
      <p className="mt-1.5 text-[0.95rem] leading-snug text-ink-soft">{f.blurb}</p>
      <div className="mt-3 flex flex-wrap gap-2 group-has-[[open]]/card:hidden" aria-label={`${f.label} converts to`}>
        {(more ? [...targets].sort((a, b) => common(a) - common(b)).slice(0, PREVIEW) : targets).map((t) => <Target key={t} from={f} to={t} />)}
      </div>
      {more && (
        <details className="group/more">
          <summary className="mt-1 -mb-2 inline-flex h-11 cursor-pointer list-none items-center gap-1.5 rounded-full px-1 font-semibold text-mulberry-600 [&::-webkit-details-marker]:hidden">
            <span className="group-open/more:hidden">All {targets.length} formats</span>
            <span className="hidden group-open/more:inline">Fewer</span>
            <ChevronDown aria-hidden className="size-4 transition-transform duration-200 group-open/more:rotate-180" />
          </summary>
          <TargetGroups from={f} targets={targets} />
        </details>
      )}
    </li>
  );
}

export default function Formats() {
  const families = (Object.keys(FAMILY_LABELS) as Family[])
    .map((f) => [f, Object.values(FORMATS).filter((x) => x.family === f && targetsFor(x.id).length)] as const)
    .filter(([, list]) => list.length);
  const total = families.reduce((n, [, l]) => n + l.length, 0);
  return (
    <main className="mx-auto max-w-6xl px-4 pt-8 pb-16 sm:px-6 md:pt-14">
      <Seo title="All formats" description={`Every format Burrow converts, ${total} in all, and what each one turns into.`} canonical="/formats" />
      <h1 className="text-display">All formats</h1>
      <p className="mt-4 mb-8 max-w-xl text-lead text-ink-soft">{total} formats, all converted on your device. Find yours to see what it can become.</p>
      <div className="max-w-2xl"><SearchBox /></div>
      {/* Jump bar: the page is long, so each group is one tap away. */}
      <nav aria-label="Format groups" className="sticky top-16 z-20 -mx-4 mt-10 border-b border-thread/70 bg-silk/90 px-4 py-2 backdrop-blur-md sm:-mx-6 sm:px-6">
        <ul className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {families.map(([family, list]) => (
            <li key={family} className="shrink-0">
              <a href={`#f-${family}`} className="inline-flex h-11 items-center gap-1.5 rounded-full border border-thread bg-surface px-4 font-semibold whitespace-nowrap hover:border-mulberry-600">
                {FAMILY_LABELS[family]} <span className="font-normal text-ink-soft">{list.length}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {families.map(([family, list]) => {
        const [icon, line] = FAMILY[family];
        return (
          <section key={family} aria-labelledby={`f-${family}`} className="mt-12 md:mt-16">
            <div className="mb-5 flex items-center gap-4">
              <IconTile icon={icon} className="size-12 rounded-2xl" />
              <div className="min-w-0">
                <h2 id={`f-${family}`} className="scroll-mt-36 text-title">
                  {FAMILY_LABELS[family]} <span className="font-normal text-ink-soft">{list.length}</span>
                </h2>
                <p className="text-ink-soft">{line}</p>
              </div>
            </div>
            <ul className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((f) => <FormatCard key={f.id} f={f} />)}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
