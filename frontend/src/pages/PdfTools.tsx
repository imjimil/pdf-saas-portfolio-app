import { Link, useSearchParams } from 'react-router';
import { Converter } from '../converter/Converter';
import { ACTIONS } from '../convert/pairs';
import { Seo } from '../layout/Seo';
import { cn } from '../lib/cn';

export default function PdfTools() {
  const [params] = useSearchParams();
  const action = ACTIONS.find((a) => a.id === params.get('action'));
  return (
    <main className="mx-auto max-w-6xl px-4 pt-8 pb-8 sm:px-6 md:pt-14">
      <Seo
        title={action ? `${action.label} PDF` : 'PDF tools'}
        description={action ? `${action.summary} Private, in your browser.` : 'Merge, split, organize, compress, protect, unlock, watermark and number PDFs privately in your browser.'}
        canonical={action ? `/pdf?action=${action.id}` : '/pdf'}
      />
      <h1 className="text-display">{action ? `${action.label}` : 'PDF tools'}</h1>
      <p className="mt-4 mb-8 max-w-xl text-lg text-ink-soft">{action ? action.summary : 'Everything you need to do with a PDF, without uploading it.'}</p>
      <nav aria-label="PDF tools" className="mb-8">
        <ul className="flex flex-wrap gap-2">
          {ACTIONS.map((a) => (
            <li key={a.id}>
              <Link
                to={`/pdf?action=${a.id}`}
                aria-current={a === action ? 'page' : undefined}
                className={cn('inline-flex h-11 items-center rounded-chip border border-thread px-3 hover:bg-thread', a === action ? 'bg-mulberry text-silk hover:bg-mulberry' : 'bg-surface')}
              >
                {a.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Converter key={action?.id ?? 'none'} initialAction={action?.id} />
    </main>
  );
}
