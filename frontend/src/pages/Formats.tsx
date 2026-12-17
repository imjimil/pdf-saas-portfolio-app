import { FAMILY_LABELS, FORMATS, dotExt, type Family } from '../formats/formats';
import { targetsFor } from '../convert/pairs';
import { Seo } from '../layout/Seo';
import { SearchBox } from '../search/SearchBox';
import { PairLink } from './PairLink';

export default function Formats() {
  const families = (Object.keys(FAMILY_LABELS) as Family[])
    .map((f) => [f, Object.values(FORMATS).filter((x) => x.family === f && targetsFor(x.id).length)] as const)
    .filter(([, list]) => list.length);
  const total = families.reduce((n, [, l]) => n + l.length, 0);
  return (
    <main className="mx-auto max-w-6xl px-4 pt-8 pb-8 sm:px-6 md:pt-14">
      <Seo title="All formats" description={`Every format Cocoon converts, ${total} in all, and what each one turns into.`} canonical="/formats" />
      <h1 className="text-display">All formats</h1>
      <p className="mt-4 mb-8 max-w-xl text-lg text-ink-soft">{total} formats, each converted on your device. Pick one to see what it turns into.</p>
      <div className="max-w-2xl"><SearchBox /></div>
      {families.map(([family, list]) => (
        <section key={family} aria-labelledby={`f-${family}`} className="mt-14">
          <h2 id={`f-${family}`} className="text-title">{FAMILY_LABELS[family]}</h2>
          <div className="mt-4 divide-y divide-thread border-y border-thread">
            {list.map((f) => {
              const targets = targetsFor(f.id);
              return (
                <details key={f.id}>
                  <summary className="flex min-h-14 cursor-pointer flex-wrap items-baseline gap-x-3 py-3">
                    <span className="ext text-lg font-semibold">{dotExt(f.id)}</span>
                    <span className="font-semibold">{f.label}</span>
                    <span className="text-ink-soft">{f.blurb}. Converts to {targets.length} {targets.length === 1 ? 'format' : 'formats'}.</span>
                  </summary>
                  <div className="flex flex-wrap gap-2 pb-4">{targets.map((p) => <PairLink key={p.to} from={p.from} to={p.to} />)}</div>
                </details>
              );
            })}
          </div>
        </section>
      ))}
    </main>
  );
}
