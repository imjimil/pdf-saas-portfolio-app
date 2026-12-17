import { useSearchParams } from 'react-router';
import { Converter } from '../converter/Converter';
import { findAction } from '../convert/pairs';
import { Seo } from '../layout/Seo';
import { ToolGrid } from './ToolGrid';

interface Copy {
  title: string;
  description: string;
  intro: string;
  /** Shown in the drop zone once a tool is picked. */
  toolHint: string;
  /** Shown in the drop zone before one is. */
  startHint: string;
  /** A tool's page title from its name, e.g. "Merge into one PDF". */
  seoTitle: (label: string) => string;
}

// Each tools page is one entry here plus the actions whose `page` names it.
const COPY = {
  pdf: {
    title: 'PDF tools',
    description: 'Merge, split, organize, compress, protect, unlock, watermark and number PDFs privately in your browser.',
    intro: 'Pick a tool, or add a PDF and choose what to do with it.',
    toolHint: 'Add the PDFs to work on.',
    startHint: 'Add a PDF, then pick a tool for it.',
    seoTitle: (label) => `${label} PDF`,
  },
  image: {
    title: 'Image tools',
    description: 'Resize, compress, rotate and remove location info from photos privately in your browser.',
    intro: 'Pick a tool, or add images and choose what to do with them.',
    toolHint: 'Add the images to work on.',
    startHint: 'Add images, then pick a tool for them.',
    seoTitle: (label) => `${label} · Image tools`,
  },
} satisfies Record<string, Copy>;

export default function ActionPage({ page }: { page: keyof typeof COPY }) {
  const [params] = useSearchParams();
  const copy: Copy = COPY[page];
  const found = findAction(params.get('action') ?? '');
  // An action from another tools page (or none) shows this page's overview.
  const action = found?.page === page ? found : undefined;
  const canonical = `/${page}`;
  return (
    <main className="mx-auto max-w-6xl px-4 pt-8 pb-8 sm:px-6 md:pt-14">
      <Seo
        title={action ? copy.seoTitle(action.label) : copy.title}
        description={action ? `${action.summary} Private, in your browser.` : copy.description}
        canonical={action ? `${canonical}?action=${action.id}` : canonical}
      />
      <h1 className="text-display">{action ? action.label : copy.title}</h1>
      <p className="mt-4 mb-8 max-w-xl text-lead text-ink-soft">{action ? action.summary : copy.intro}</p>
      {action ? (
        <>
          <div className="mb-6"><ToolGrid page={page} current={action.id} compact /></div>
          <Converter key={action.id} initialAction={action.id} hint={copy.toolHint} />
        </>
      ) : (
        <>
          <ToolGrid page={page} />
          <h2 className="mt-14 mb-5 text-title">Or start with a file</h2>
          <Converter hint={copy.startHint} />
        </>
      )}
    </main>
  );
}
