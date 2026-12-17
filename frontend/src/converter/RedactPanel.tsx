import { useEffect, useRef, useState, type FormEvent } from 'react';
import { clampBox, type Box } from '../convert/placement';
import { toConvertError } from '../convert/errors';
import { runJob } from '../convert/runner';
import { Mark } from '../brand/Logo';
import { Button } from '../ui/Button';
import type { PanelProps } from './panels';
import { PagePlacer } from './PagePlacer';
import { PdfPassword, isPasswordError } from './PageGrid';
import { usePdfPages } from './usePdfPages';

const PAGE_PX = 1000;
const FIND: [string, string][] = [['words', 'Words'], ['email', 'Email addresses'], ['phone', 'Phone numbers'], ['card', 'Card numbers']];
const field = 'h-12 rounded-[0.875rem] border border-thread bg-silk px-4 text-mulberry';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 'es'}`;
const same = (a: Box, b: Box) => a.page === b.page && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/** Redact: mark areas on the pages, or find text and mark every match. The result is the `boxes` option. */
export function RedactPanel({ files, options, setOption }: PanelProps) {
  const password = options.password as string | undefined;
  const { pages, error } = usePdfPages(files[0], password, PAGE_PX);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [pattern, setPattern] = useState('words');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [finding, setFinding] = useState(false);

  const report = useRef(setOption);
  report.current = setOption;
  useEffect(() => report.current('boxes', boxes.length ? boxes : undefined), [boxes]);

  async function find(e: FormEvent) {
    e.preventDefault();
    setFinding(true);
    setStatus('');
    try {
      const file = files[0];
      const [out] = await runJob('pdf', { kind: 'action', action: 'find-text', from: 'pdf', files: [{ name: file.name, bytes: await file.arrayBuffer() }], options: { password, pattern, query } }, () => {});
      const found: Box[] = JSON.parse(new TextDecoder().decode(out.bytes));
      const onPages = new Set(found.map((b) => b.page)).size;
      setStatus(found.length ? `Found ${plural(found.length, 'match')} on ${onPages} page${onPages === 1 ? '' : 's'}.` : 'No matches found.');
      setBoxes((current) => [...current, ...found.filter((f) => !current.some((b) => same(b, f)))]);
    } catch (err) {
      setStatus(toConvertError(err).message);
    } finally {
      setFinding(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-soft">
        Redacted pages become images, so their text can't be selected or searched. Comments, links, form fields, attachments and document info are removed from the whole file.
      </p>

      {isPasswordError(error) ? (
        <PdfPassword error={error!} initial={password} onSubmit={(v) => setOption('password', v)} />
      ) : error ? (
        <p className="text-ember">{error.message}</p>
      ) : !pages.length ? (
        <p className="flex items-center gap-2 text-ink-soft">
          <Mark size={22} spinning /> Loading pages…
        </p>
      ) : (
        <>
          <form onSubmit={find} className="flex flex-col gap-2">
            <h3 className="text-lg">Find and redact</h3>
            <div className="flex flex-wrap gap-2">
              <select aria-label="What to find" value={pattern} onChange={(e) => setPattern(e.target.value)} className={field}>
                {FIND.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              {pattern === 'words' && <input type="text" aria-label="Words to find" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} className={`${field} min-w-0 flex-1`} />}
              <Button type="submit" variant="secondary" disabled={finding}>Find</Button>
            </div>
            <p className="text-sm text-ink-soft">If something isn't found, draw a box over it.</p>
          </form>
          <PagePlacer
            pages={pages}
            boxes={boxes}
            onChange={setBoxes}
            noun="redaction"
            newBox={(page, cx, cy) => clampBox({ page, x: cx - 0.15, y: cy - 0.02, w: 0.3, h: 0.04 })}
            render={() => <span className="block size-full bg-black/85" />}
          />
        </>
      )}
      <p aria-live="polite" className="min-h-6 font-semibold text-mulberry-600">{status}</p>
    </div>
  );
}
