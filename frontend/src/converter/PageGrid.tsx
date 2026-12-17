import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCw, Trash2, Undo2 } from 'lucide-react';
import { runJob } from '../convert/runner';
import { toConvertError } from '../convert/errors';
import type { PageSpec } from '../engines/pdf/ops';
import { Mark } from '../brand/Logo';
import { Button } from '../ui/Button';
import { useObjectUrls } from './Results';
import type { OutputFile } from '../convert/types';

const btn = 'grid size-11 cursor-pointer place-items-center rounded-full bg-surface/90 text-mulberry hover:bg-thread disabled:opacity-30';

/** Reorder, rotate and delete pages with buttons (no drag required). */
export function PageGrid({ file, password, onPassword, onChange }: { file: File; password?: string; onPassword: (password: string) => void; onChange: (layout: PageSpec[]) => void }) {
  const [thumbs, setThumbs] = useState<OutputFile[]>([]);
  const [error, setError] = useState<{ code: string; message: string }>();
  const [typed, setTyped] = useState(password ?? '');
  const [layout, setLayout] = useState<PageSpec[]>([]);
  const urls = useObjectUrls(thumbs);

  useEffect(() => {
    let live = true;
    setError(undefined);
    file.arrayBuffer().then((bytes) =>
      runJob('pdf', { kind: 'action', action: 'thumbnails', from: 'pdf', files: [{ name: file.name, bytes }], options: { password, maxPx: 220 } }, () => {})
        .then((t) => {
          if (!live) return;
          setThumbs(t);
          setLayout(t.map((_, index) => ({ index, rotate: 0 })));
        })
        .catch((e) => live && setError(toConvertError(e))),
    );
    return () => void (live = false);
  }, [file, password]);

  const report = useRef(onChange);
  report.current = onChange;
  useEffect(() => void (layout.length && report.current(layout)), [layout]);

  if (error?.code === 'password-required' || error?.code === 'wrong-password')
    return (
      <form className="flex flex-col gap-3" onSubmit={(e) => (e.preventDefault(), typed && onPassword(typed))}>
        <p className={error.code === 'wrong-password' ? 'text-ember' : 'text-ink-soft'}>{error.message}</p>
        <label className="flex flex-col gap-1.5 font-semibold">
          Password
          <input type="password" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} className="h-12 rounded-[0.875rem] border border-thread bg-silk px-4 font-normal text-mulberry" />
        </label>
        <Button type="submit" disabled={!typed}>Open PDF</Button>
      </form>
    );
  if (error) return <p className="text-ember">{error.message}</p>;
  if (!thumbs.length)
    return (
      <p className="flex items-center gap-2 text-ink-soft">
        <Mark size={22} spinning /> Loading pages…
      </p>
    );

  const update = (fn: (l: PageSpec[]) => PageSpec[]) => setLayout((l) => fn([...l]));
  const deleted = thumbs.length - layout.length;

  return (
    <div>
      <h3 className="mb-3 text-lg">Pages</h3>
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {layout.map((p, i) => (
          <li key={p.index} className="flex flex-col items-center gap-2 rounded-chip border border-thread bg-silk p-2">
            <div className="grid aspect-square w-full place-items-center overflow-hidden">
              <img
                src={urls[p.index]}
                alt={`Page ${p.index + 1}`}
                className="max-h-full max-w-full shadow-sm transition-transform duration-300 ease-out-soft"
                style={{ transform: `rotate(${p.rotate}deg)` }}
              />
            </div>
            <span className="text-sm font-semibold">Page {p.index + 1}</span>
            <div className="flex gap-0.5">
              <button type="button" className={btn} disabled={i === 0} aria-label={`Move page ${p.index + 1} earlier`} onClick={() => update((l) => ([l[i - 1], l[i]] = [l[i], l[i - 1]], l))}>
                <ArrowLeft className="size-4" />
              </button>
              <button type="button" className={btn} aria-label={`Rotate page ${p.index + 1}`} onClick={() => update((l) => ((l[i] = { ...p, rotate: (p.rotate + 90) % 360 }), l))}>
                <RotateCw className="size-4" />
              </button>
              <button type="button" className={btn} disabled={layout.length === 1} aria-label={`Delete page ${p.index + 1}`} onClick={() => update((l) => l.filter((_, j) => j !== i))}>
                <Trash2 className="size-4" />
              </button>
              <button type="button" className={btn} disabled={i === layout.length - 1} aria-label={`Move page ${p.index + 1} later`} onClick={() => update((l) => ([l[i + 1], l[i]] = [l[i], l[i + 1]], l))}>
                <ArrowRight className="size-4" />
              </button>
            </div>
          </li>
        ))}
      </ol>
      {deleted > 0 && (
        <button type="button" onClick={() => setLayout(thumbs.map((_, index) => ({ index, rotate: 0 })))} className="mt-3 inline-flex h-11 cursor-pointer items-center gap-2 rounded-full px-3 font-semibold text-mulberry-600 hover:bg-thread">
          <Undo2 className="size-4" aria-hidden /> Restore {deleted} deleted page{deleted > 1 ? 's' : ''}
        </button>
      )}
    </div>
  );
}
