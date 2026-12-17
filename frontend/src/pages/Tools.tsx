import { Link } from 'react-router';
import { GitCompare, Minimize2 } from 'lucide-react';
import { Seo } from '../layout/Seo';
import { IconTile, ToolGrid, tileClass } from './ToolGrid';

/** Every tool Burrow has, grouped by what it works on. Later tool pages add a section each. */
export default function Tools() {
  return (
    <main className="mx-auto max-w-6xl px-4 pt-8 pb-8 sm:px-6 md:pt-14">
      <Seo title="Tools" description="Every tool Burrow has, all running privately on your device." canonical="/tools" />
      <h1 className="text-display">Tools</h1>
      <p className="mt-4 mb-10 max-w-xl text-lead text-ink-soft">Everything Burrow can do to your files, right on your device.</p>
      <section aria-labelledby="compress">
        <h2 id="compress" className="mb-5 text-title">Compress</h2>
        <Link to="/compress" className={`${tileClass} sm:max-w-md`}>
          <IconTile icon={Minimize2} />
          <span className="min-w-0">
            <span className="block font-semibold">Compress files</span>
            <span className="block text-[0.95rem] leading-snug text-ink-soft">Photos, PDFs and Office files, many at once.</span>
          </span>
        </Link>
      </section>
      <section aria-labelledby="pdf-tools" className="mt-12">
        <h2 id="pdf-tools" className="mb-5 text-title">PDF tools</h2>
        <ToolGrid page="pdf" />
      </section>
      <section aria-labelledby="image-tools" className="mt-12">
        <h2 id="image-tools" className="mb-5 text-title">Image tools</h2>
        <ToolGrid page="image" />
      </section>
      <section aria-labelledby="compare" className="mt-12">
        <h2 id="compare" className="mb-5 text-title">Compare</h2>
        <Link to="/compare" className={`${tileClass} sm:max-w-md`}>
          <IconTile icon={GitCompare} />
          <span className="min-w-0">
            <span className="block font-semibold">Compare PDFs</span>
            <span className="block text-[0.95rem] leading-snug text-ink-soft">See what changed between two versions.</span>
          </span>
        </Link>
      </section>
      <p className="mt-12 text-ink-soft">
        Looking to change a file's format instead? <Link className="font-semibold text-mulberry-600 underline" to="/formats">See every format Burrow converts.</Link>
      </p>
    </main>
  );
}
