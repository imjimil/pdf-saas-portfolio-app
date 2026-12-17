import { Converter } from '../converter/Converter';
import { Seo } from '../layout/Seo';

/** Photos, PDFs, Office files and e-books in one batch: each kind gets the compress action that accepts it. */
const COMPRESS_ACTIONS = ['compress', 'compress-image', 'compress-office'];

export default function Compress() {
  return (
    <main className="mx-auto max-w-6xl px-4 pt-8 pb-8 sm:px-6 md:pt-14">
      <Seo
        title="Compress files"
        description="Compress photos, PDFs, Word, PowerPoint and Excel files in bulk, privately in your browser."
        canonical="/compress"
      />
      <h1 className="text-display">Compress files</h1>
      <p className="mt-4 mb-8 max-w-xl text-lead text-ink-soft">Make photos, PDFs and Office files smaller, many at once. Nothing is uploaded.</p>
      <Converter initialAction={COMPRESS_ACTIONS} hint="Add photos, PDFs, Word, PowerPoint or Excel files, as many as you like." />
    </main>
  );
}
