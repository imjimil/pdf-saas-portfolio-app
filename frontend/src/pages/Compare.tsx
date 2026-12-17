import { Fragment, useEffect, useRef, useState } from 'react';
import { Mark } from '../brand/Logo';
import { diffPixels, type DiffOp } from '../convert/diff';
import { toConvertError } from '../convert/errors';
import { runJob } from '../convert/runner';
import type { InputFile, OutputFile } from '../convert/types';
import { PdfPassword, isPasswordError } from '../converter/PageGrid';
import { useObjectUrls } from '../converter/Results';
import { Seo } from '../layout/Seo';
import { cn } from '../lib/cn';
import { Button } from '../ui/Button';

type Side = 'a' | 'b';

interface PageDiff {
  /** 1-based page number on each side; `null` when that file has no such page. */
  a: number | null;
  b: number | null;
  ops: DiffOp[];
}

interface Done {
  pages: PageDiff[];
  thumbs: Record<Side, OutputFile[]>;
}

const THUMB_PX = 900;
const NO_TEXT = 'No text on this page to compare. Use "Highlight changed areas" to compare how it looks.';
const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
const toInput = async (f: File): Promise<InputFile> => ({ name: f.name, bytes: await f.arrayBuffer() });
const changed = (p: PageDiff) => p.ops.some((o) => o.t !== 'same');

/** A drop target and button for one of the two files. */
function Slot({ side, label, file, onFile }: { side: Side; label: string; file?: File; onFile: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const take = (f?: File) => f && isPdf(f) && onFile(f);
  return (
    <div
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => (e.preventDefault(), setOver(false), take(e.dataTransfer.files[0]))}
      className={cn('flex flex-col items-start gap-3 rounded-panel border border-dashed bg-surface p-5', over ? 'border-mulberry-600 bg-thread' : 'border-thread')}
    >
      <h2 className="text-lg">{label}</h2>
      <p className="min-h-6 max-w-full truncate text-ink-soft">{file?.name ?? 'No file chosen'}</p>
      <Button variant="secondary" aria-label={`Choose PDF, ${label.toLowerCase()}`} onClick={() => input.current?.click()}>
        Choose PDF
      </Button>
      <input
        ref={input}
        hidden
        type="file"
        accept="application/pdf,.pdf"
        aria-label={`Choose the ${label.toLowerCase()} PDF`}
        onChange={(e) => (take(e.target.files?.[0]), (e.target.value = ''))}
        data-side={side}
      />
    </div>
  );
}

/** Draws red over the pixels of `changed` that differ from `original`. */
function Overlay({ original, changed: after }: { original: string; changed: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  // Diffing pixels is real work: do it only for pages scrolled near the screen, not for every page at once.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    if (!('IntersectionObserver' in window)) return setNear(true);
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setNear(true), io.disconnect()), { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!near) return;
    let live = true;
    const load = (src: string) =>
      new Promise<HTMLImageElement>((done, fail) => {
        const img = new Image();
        img.onload = () => done(img);
        img.onerror = fail;
        img.src = src;
      });
    void Promise.all([load(original), load(after)]).then(([a, b]) => {
      if (!live || !canvas.current) return;
      const { naturalWidth: w, naturalHeight: h } = b;
      const read = (img: HTMLImageElement) => {
        const ctx = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true })!;
        // At its own size, top-left aligned: a page of another size shows its extra area as changed instead of stretching.
        ctx.drawImage(img, 0, 0);
        return ctx.getImageData(0, 0, Math.min(w, img.naturalWidth), Math.min(h, img.naturalHeight));
      };
      const { mask } = diffPixels(read(b), read(a));
      Object.assign(canvas.current, { width: w, height: h });
      canvas.current.getContext('2d')!.putImageData(new ImageData(mask.data as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0);
    });
    return () => void (live = false);
  }, [original, after, near]);
  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />;
}

function TextDiff({ ops }: { ops: DiffOp[] }) {
  return (
    <p className="leading-relaxed">
      {ops.map((op, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          {op.t === 'same' ? (
            op.s
          ) : op.t === 'del' ? (
            <del className="bg-ember/15 line-through"><span className="sr-only">removed: </span>{op.s}</del>
          ) : (
            <ins className="bg-leaf/15 underline"><span className="sr-only">added: </span>{op.s}</ins>
          )}
        </Fragment>
      ))}
    </p>
  );
}

function Results({ done }: { done: Done }) {
  const [onlyChanged, setOnlyChanged] = useState(true);
  const [visual, setVisual] = useState(false);
  const urls = { a: useObjectUrls(done.thumbs.a), b: useObjectUrls(done.thumbs.b) };
  const total = done.pages.length;
  const changes = done.pages.filter(changed).length;
  const shown = done.pages.map((p, i) => [p, i + 1] as const).filter(([p]) => !onlyChanged || changed(p) || !p.ops.length);
  const check = 'inline-flex min-h-11 cursor-pointer items-center gap-2';

  return (
    <div className="mt-8 flex flex-col gap-6">
      <div aria-live="polite">
        <h2 className="text-title">{changes ? `Changes on ${changes} of ${total} page${total === 1 ? '' : 's'}.` : 'No differences in the text.'}</h2>
      </div>
      <div className="flex flex-wrap gap-x-6">
        <label className={check}>
          <input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} className="size-5 accent-mulberry" />
          Show only pages with changes
        </label>
        <label className={check}>
          <input type="checkbox" checked={visual} onChange={(e) => setVisual(e.target.checked)} className="size-5 accent-mulberry" />
          Highlight changed areas
        </label>
      </div>
      {shown.map(([p, n]) => (
        <section key={n} aria-labelledby={`page-${n}`} className="flex flex-col gap-3 rounded-panel border border-thread bg-surface p-5">
          <h3 id={`page-${n}`} className="text-lg">
            Page {n}
            {(p.a === null || p.b === null) && <span className="ml-3 text-sm font-normal text-ink-soft">{p.a === null ? 'Only in the changed file' : 'Only in the original'}</span>}
          </h3>
          {p.ops.length ? <TextDiff ops={p.ops} /> : <p className="text-ink-soft">{NO_TEXT}</p>}
          {visual && (
            <div className="grid gap-3 sm:grid-cols-2">
              {p.a !== null && <img src={urls.a[p.a - 1]} alt={`Original page ${p.a}`} loading="lazy" className="w-full rounded-chip border border-thread" />}
              {p.b !== null && (
                <div className="relative">
                  <img src={urls.b[p.b - 1]} alt={`Changed page ${p.b}`} loading="lazy" className="w-full rounded-chip border border-thread" />
                  {p.a !== null && urls.a[p.a - 1] && urls.b[p.b - 1] && <Overlay original={urls.a[p.a - 1]!} changed={urls.b[p.b - 1]!} />}
                </div>
              )}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

/** Two PDFs in, a page-by-page diff out. Not a file-in, file-out tool, so it isn't a `Converter` page. */
export default function Compare() {
  const [files, setFiles] = useState<Partial<Record<Side, File>>>({});
  const [passwords, setPasswords] = useState<Partial<Record<Side, string>>>({});
  const [run, setRun] = useState<{ status: 'idle' | 'running' | 'error' | 'done'; error?: { code: string; message: string }; done?: Done }>({ status: 'idle' });

  const choose = (side: Side) => (file: File) => {
    setFiles((f) => ({ ...f, [side]: file }));
    setPasswords((p) => ({ ...p, [side]: undefined }));
    setRun({ status: 'idle' });
  };

  async function compare(pw = passwords) {
    if (!files.a || !files.b) return;
    setRun({ status: 'running' });
    try {
      const { a: fa, b: fb } = { a: files.a, b: files.b };
      // A job takes its buffers with it, so each one reads the files afresh.
      const [json] = await runJob('pdf', { kind: 'action', action: 'compare-text', from: 'pdf', files: await Promise.all([toInput(fa), toInput(fb)]), options: { passwordA: pw.a, passwordB: pw.b } }, () => {});
      const { pages }: { pages: PageDiff[] } = JSON.parse(new TextDecoder().decode(json.bytes));
      const thumbs = async (file: File, password?: string) => runJob('pdf', { kind: 'action', action: 'thumbnails', from: 'pdf', files: [await toInput(file)], options: { password, maxPx: THUMB_PX } }, () => {});
      setRun({ status: 'done', done: { pages, thumbs: { a: await thumbs(fa, pw.a), b: await thumbs(fb, pw.b) } } });
    } catch (e) {
      setRun({ status: 'error', error: toConvertError(e) });
    }
  }

  // The engine says which file wants a password by naming it at the start of the message.
  const locked: Side | undefined = isPasswordError(run.error) ? (run.error!.message.startsWith('Original') ? 'a' : 'b') : undefined;

  return (
    <main className="mx-auto max-w-6xl px-4 pt-8 pb-8 sm:px-6 md:pt-14">
      <Seo title="Compare PDFs" description="See what changed between two versions of a PDF, privately in your browser." canonical="/compare" />
      <h1 className="text-display">Compare PDFs</h1>
      <p className="mt-4 mb-8 max-w-xl text-lead text-ink-soft">See what changed between two versions. Nothing is uploaded.</p>

      <div className="grid gap-4 md:grid-cols-2">
        <Slot side="a" label="Original" file={files.a} onFile={choose('a')} />
        <Slot side="b" label="Changed" file={files.b} onFile={choose('b')} />
      </div>

      <div className="mt-6 flex flex-col gap-4">
        {locked ? (
          <div className="max-w-md">
            <PdfPassword
              key={locked + run.error!.code}
              error={run.error!}
              onSubmit={(password) => {
                const next = { ...passwords, [locked]: password };
                setPasswords(next);
                void compare(next);
              }}
            />
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Button size="lg" disabled={!files.a || !files.b || run.status === 'running'} onClick={() => compare()}>
              Compare
            </Button>
            {run.status === 'running' && (
              <span className="flex items-center gap-2 text-ink-soft"><Mark size={22} spinning /> Comparing…</span>
            )}
          </div>
        )}
        {run.status === 'error' && !locked && <p role="alert" className="text-ember">{run.error!.message}</p>}
      </div>

      {run.done && <Results done={run.done} />}
    </main>
  );
}
