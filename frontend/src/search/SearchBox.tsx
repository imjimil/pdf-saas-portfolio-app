import { useId, useState } from 'react';
import { Link } from 'react-router';
import { Search } from 'lucide-react';
import { FORMATS, dotExt } from '../formats/formats';
import { pairSlug } from '../convert/pairs';
import { searchPairs } from './searchPairs';

const LIMIT = 12;

export function SearchBox({ initial = '', autoFocus }: { initial?: string; autoFocus?: boolean }) {
  const [q, setQ] = useState(initial);
  const id = useId();
  const results = searchPairs(q).slice(0, LIMIT);
  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-semibold">Search conversions</label>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-soft" aria-hidden />
        <input
          id={id}
          type="search"
          value={q}
          autoFocus={autoFocus}
          onChange={(e) => setQ(e.target.value)}
          placeholder="heic to jpg, word to pdf…"
          className="h-12 w-full rounded-full border border-thread bg-surface pr-4 pl-12 text-base text-mulberry placeholder:text-ink-soft"
        />
      </div>
      {q.trim() && (
        <div aria-live="polite">
          {results.length ? (
            <ul className="mt-3 flex flex-wrap gap-2">
              {results.map((p) => (
                <li key={pairSlug(p)}>
                  <Link to={`/convert/${pairSlug(p)}`} className="inline-flex h-11 items-center gap-1.5 rounded-chip border border-thread bg-surface px-3 hover:bg-thread">
                    <span className="ext">{dotExt(p.from)}</span> to <span className="ext">{dotExt(p.to)}</span>
                    <span className="sr-only">({FORMATS[p.from]?.label} to {FORMATS[p.to]?.label})</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-ink-soft">No conversions match “{q.trim()}”. Try a file extension like .heic or a name like Word.</p>
          )}
        </div>
      )}
    </div>
  );
}
