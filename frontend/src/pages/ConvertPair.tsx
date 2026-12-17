import { useParams } from 'react-router';
import { Converter } from '../converter/Converter';
import { parsePairSlug, targetsFor } from '../convert/pairs';
import { FORMATS, dotExt } from '../formats/formats';
import { Seo } from '../layout/Seo';
import NotFound from './NotFound';
import { PairLink } from './PairLink';

export default function ConvertPair() {
  const { pair: slug = '' } = useParams();
  const pair = parsePairSlug(slug);
  if (!pair) return <NotFound query={slug.replace(/-/g, ' ')} />;
  const from = FORMATS[pair.from];
  const to = FORMATS[pair.to];
  const more = targetsFor(pair.from).filter((p) => p.to !== pair.to).slice(0, 8);
  return (
    <main className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 md:pt-14">
      <Seo
        title={`Convert ${from.label} to ${to.label}`}
        description={`Convert ${dotExt(pair.from)} to ${dotExt(pair.to)} in your browser. Free, private, nothing is uploaded.`}
        canonical={`/convert/${slug.toLowerCase()}`}
      />
      <div className="mb-8 max-w-3xl md:mb-12">
        <h1 className="text-display">Convert {from.label} to {to.label}</h1>
        <p className="mt-4 max-w-xl text-lg text-ink-soft">
          {from.blurb} to {to.blurb.charAt(0).toLowerCase() + to.blurb.slice(1)}, right on your device.
        </p>
        {pair.note && <p className="mt-3 max-w-xl text-ink-soft">{pair.note}</p>}
      </div>
      <Converter key={slug} initialTarget={pair.to} hint={`Add your ${dotExt(pair.from)} files, one or many. Or paste them.`} />
      {more.length > 0 && (
        <section aria-labelledby="more" className="mt-20 pb-8">
          <h2 id="more" className="text-title">Other ways to convert {from.label}</h2>
          <div className="mt-6 flex flex-wrap gap-2">{more.map((p) => <PairLink key={p.to} from={p.from} to={p.to} />)}</div>
        </section>
      )}
    </main>
  );
}
