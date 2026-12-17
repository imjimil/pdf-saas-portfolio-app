import { Seo } from '../layout/Seo';
import { SearchBox } from '../search/SearchBox';

export default function NotFound({ query = '' }: { query?: string }) {
  return (
    <main className="mx-auto max-w-3xl px-4 pt-10 sm:px-6 md:pt-16">
      <Seo title="Page not found" description="This page doesn't exist. Search for the conversion you need." canonical="/" />
      <h1 className="text-display">Page not found</h1>
      <p className="mt-4 mb-8 text-lg text-ink-soft">There's no page at this address. Search for the conversion you need instead.</p>
      <SearchBox initial={query} autoFocus />
    </main>
  );
}
