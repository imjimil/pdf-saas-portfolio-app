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
import { inputClass } from './OptionsForm';

const PAGE_PX = 1400;
const FIND: [string, string][] = [['words', 'Words'], ['email', 'Email addresses'], ['phone', 'Phone numbers'], ['card', 'Card numbers']];

const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
const same = (a: Box, b: Box) => a.page === b.page && Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && Math.abs(a.w - b.w) < 1e-6 && Math.abs(a.h - b.h) < 1e-6;

/** Redact: mark areas on the pages, or find text and mark every match. The result is the `boxes` option. */
export function RedactPanel({ files, options, setOption }: PanelProps) {
  const password = options.password as string | undefined;
  const { pages, error, show } = usePdfPages(files[0], password, PAGE_PX);
  const [boxes, setBoxes] = useState<Box[]>(() => (options.boxes as Box[] | undefined) ?? []);
  const [page, setPage] = useState(0);
  const [pattern, setPattern] = useState('words');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<{ text: string; warn?: boolean }>();
  const [finding, setFinding] = useState(false);

  const report = useRef(setOption);
  report.current = setOption;
  useEffect(() => report.current('boxes', boxes.length ? boxes : undefined), [boxes]);

  async function find(e: FormEvent) {
    e.preventDefault();
    if (pattern === 'words' && !query.trim()) return setStatus({ text: 'Type the words to find first.', warn: true });
    setFinding(true);
    setStatus(undefined);
    try {
      const file = files[0];
      const [out] = await runJob('pdf', { kind: 'action', action: 'find-text', from: 'pdf', files: [{ name: file.name, bytes: await file.arrayBuffer() }], options: { password, pattern, query } }, () => {});
      const found: Box[] = JSON.parse(new TextDecoder().decode(out.bytes));
      const fresh = found.filter((f) => !boxes.some((b) => same(b, f)));
      const onPages = [...new Set(found.map((b) => b.page))].sort((a, b) => a - b);
      if (!found.length)
        setStatus({ text: "No matches found. Text inside pictures or scanned pages can't be searched: if you can still see it, draw a box over it.", warn: true });
      else
        setStatus({
          text: `Found ${plural(found.length, 'match', 'matches')} on ${plural(onPages.length, 'page')}${fresh.length < found.length ? ` (${found.length - fresh.length} already marked)` : ''}. Check each page before you redact.`,
        });
      if (fresh.length) setBoxes((current) => [...current, ...fresh]);
      if (onPages.length && !onPages.includes(page)) setPage(onPages[0]);
    } catch (err) {
      setStatus({ text: toConvertError(err).message, warn: true });
    } finally {
      setFinding(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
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
          <form onSubmit={find} className="flex flex-col gap-2 rounded-chip border border-thread bg-surface p-4">
            <h3 className="text-lg">Find and mark</h3>
            <div className="grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
              <select aria-label="What to find" value={pattern} onChange={(e) => setPattern(e.target.value)} className={inputClass}>
                {FIND.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              {pattern === 'words' ? (
                <input type="search" enterKeyHint="search" aria-label="Words to find" placeholder="A name, number or phrase" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} className={inputClass} />
              ) : (
                <span className="hidden sm:block" />
              )}
              <Button type="submit" variant="secondary" disabled={finding} className="h-12">
                {finding ? <Mark size={18} spinning /> : null} Find
              </Button>
            </div>
            <p aria-live="polite" className={status?.warn ? 'text-sm font-semibold text-ember' : 'text-sm font-semibold text-mulberry-600'}>
              {status?.text ?? ''}
            </p>
          </form>
          <PagePlacer
            pages={pages}
            onShow={show}
            page={page}
            onPage={setPage}
            boxes={boxes}
            onChange={setBoxes}
            noun="redaction"
            draw
            newBox={(p, cx, cy) => clampBox({ page: p, x: cx - 0.15, y: cy - 0.02, w: 0.3, h: 0.04 })}
            render={() => <span className="pointer-events-none block size-full bg-black/85" />}
          />
        </>
      )}
    </div>
  );
}
