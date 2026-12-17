import { useSearchParams } from 'react-router';
import { Converter } from '../converter/Converter';
import { ACTIONS } from '../convert/pairs';
import { Seo } from '../layout/Seo';
import { ToolGrid } from './ToolGrid';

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
      <h1 className="text-display">{action ? action.label : 'PDF tools'}</h1>
      <p className="mt-4 mb-8 max-w-xl text-lead text-ink-soft">{action ? action.summary : 'Pick a tool, or add a PDF and choose what to do with it.'}</p>
      {action ? (
        <>
          <div className="mb-6"><ToolGrid current={action.id} compact /></div>
          <Converter key={action.id} initialAction={action.id} hint="Add the PDFs to work on." />
        </>
      ) : (
        <>
          <ToolGrid />
          <h2 className="mt-14 mb-5 text-title">Or start with a file</h2>
          <Converter hint="Add a PDF, then pick a tool for it." />
        </>
      )}
    </main>
  );
}
