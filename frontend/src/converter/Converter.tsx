import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { Info, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { detectFormat } from '../formats/detect';
import { dotExt } from '../formats/formats';
import { actionOutput, findAction, findPair } from '../convert/pairs';
import { presetFor } from './preset';
import { convertPair } from '../convert/run-pair';
import { checkSize, runJob } from '../convert/runner';
import { messageFor, toConvertError } from '../convert/errors';
import type { InputFile, OptionField, OutputFile } from '../convert/types';
import { Button } from '../ui/Button';
import { Sheet } from '../ui/Sheet';
import { useIsWide } from '../lib/useMediaQuery';
import { cn } from '../lib/cn';
import { DropZone } from './DropZone';
import { FileList } from './FileList';
import { TargetPicker } from './TargetPicker';
import { OptionsForm, withDefaults } from './OptionsForm';
import { Results } from './Results';
import { PANELS } from './panels';
import { EngineDownload, autoConfirmDownload } from './EngineDownload';
import { cacheEngine, engineDownloadMB, isEngineCached } from '../convert/assets';
import { initialState, reducer, type Group } from './state';
import { dedupe } from './naming';
import { zipAll } from './zip';
import { takeSharedFiles } from '../convert/shared';

const toInput = async (f: File): Promise<InputFile> => ({ name: f.name, bytes: await f.arrayBuffer() });

/** What a group's target resolves to: a conversion pair or an action. */
function resolve(g: Group) {
  if (!g.target) return undefined;
  if (g.target.startsWith('action:')) {
    const a = findAction(g.target.slice('action:'.length));
    return a && { kind: 'action' as const, action: a, options: a.options ?? [], note: undefined, maxMB: a.maxMB };
  }
  const p = findPair(g.from, g.target);
  return p && { kind: 'pair' as const, pair: p, options: p.options ?? [], note: p.note, maxMB: p.maxMB };
}

/** The interactive panel a group's chosen action shows, if any. */
const panelOf = (g: Group) => {
  const r = resolve(g);
  return r?.kind === 'action' && r.action.panel ? PANELS[r.action.panel] : undefined;
};

/** Engines whose pairs need a big one-time download, with what it's for. The office worker fetches its own files. */
const DOWNLOADED: Record<string, string> = { office: 'convert Office files' };

interface Download { ids: string[]; purpose: string }

/** The big downloads a group's run needs: its pair's engines (the first leg's too, for a via pair), or its action's own list. */
function downloadsFor(g: Group): Download[] {
  const r = resolve(g);
  if (r?.kind === 'action') return r.action.downloads ? [r.action.downloads] : [];
  if (r?.kind !== 'pair') return [];
  const first = r.pair.via && findPair(r.pair.from, r.pair.via);
  return [r.pair.engine, ...(first ? [first.engine] : [])].filter((e) => e in DOWNLOADED).map((e) => ({ ids: [e], purpose: DOWNLOADED[e] }));
}

const PASSWORD: OptionField = { key: 'password', label: 'Password', type: 'password', default: '' };

export function Converter({ initialTarget, initialAction, hint }: { initialTarget?: string; initialAction?: string | string[]; hint?: string }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [dragging, setDragging] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const pickerRef = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const wide = useIsWide();
  const { stage, groups } = state;

  const addFiles = useCallback(
    async (files: File[]) => {
      const detected = await Promise.all(files.map(async (file) => ({ file, format: await detectFormat(file) })));
      dispatch({ type: 'add', files: detected });
      // Pair and tool pages preselect a target for the files it fits.
      const actions = initialAction === undefined ? undefined : [initialAction].flat();
      for (const from of new Set(detected.map((d) => d.format))) {
        const target = from && presetFor(from, { target: initialTarget, actions });
        if (target) dispatch({ type: 'setTarget', from, target });
      }
    },
    [initialTarget, initialAction],
  );

  // Opened from the share sheet: take the shared files in.
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('shared')) return;
    history.replaceState(history.state, '', location.pathname);
    void takeSharedFiles().then((f) => void (f.length && addFiles(f)));
  }, [addFiles]);

  // Opened from the OS ("Open with Burrow"): the installed app hands its files over here.
  useEffect(() => {
    window.launchQueue?.setConsumer(async ({ files }) => {
      if (files.length) addFiles(await Promise.all(files.map((h) => h.getFile())));
    });
  }, [addFiles]);

  // Page-wide drop, paste, and ⌘/Ctrl+O.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => hasFiles(e) && (depth++, setDragging(true));
    const leave = () => --depth <= 0 && ((depth = 0), setDragging(false));
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      if (e.dataTransfer?.files.length) addFiles([...e.dataTransfer.files]);
    };
    const paste = (e: ClipboardEvent) => e.clipboardData?.files.length && addFiles([...e.clipboardData.files]);
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        pickerRef.current?.click();
      }
    };
    addEventListener('dragenter', enter);
    addEventListener('dragleave', leave);
    addEventListener('dragover', over);
    addEventListener('drop', drop);
    addEventListener('paste', paste);
    addEventListener('keydown', key);
    return () => {
      removeEventListener('dragenter', enter);
      removeEventListener('dragleave', leave);
      removeEventListener('dragover', over);
      removeEventListener('drop', drop);
      removeEventListener('paste', paste);
      removeEventListener('keydown', key);
    };
  }, [addFiles]);

  const todo = groups.filter((g) => resolve(g));
  const units = todo.reduce((n, g) => {
    const r = resolve(g)!;
    return n + ((r.kind === 'action' && r.action.multiple) || (r.kind === 'pair' && r.pair.batch) ? 1 : g.files.length);
  }, 0);
  const fileCount = todo.reduce((n, g) => n + g.files.length, 0);
  const progress = units ? Object.values(state.progress).reduce((a, b) => a + b, 0) / units : 0;

  const [download, setDownload] = useState<{ purpose: string; mb: number; answer: (ok: boolean) => void } | null>(null);

  /**
   * Asks once for everything this run still has to download. Resolves the missing ids (empty when all are cached),
   * or null when the person says "Not now". Auto-confirms on a known non-cellular connection.
   */
  async function confirmDownloads(): Promise<string[] | null> {
    const needs = await Promise.all(todo.flatMap(downloadsFor).map(async (d) => ({ ...d, ids: await Promise.all(d.ids.map(async (id) => ((await isEngineCached(id).catch(() => false)) ? null : id))).then((r) => r.filter((id): id is string => !!id)) })));
    const missing = [...new Set(needs.flatMap((d) => d.ids))];
    if (!missing.length) return [];
    if (!autoConfirmDownload()) {
      const mb = (await Promise.all(missing.map((id) => engineDownloadMB(id).catch(() => 0)))).reduce((a, b) => a + b, 0);
      const purpose = [...new Set(needs.filter((d) => d.ids.length).map((d) => d.purpose))].join(' and ');
      const ok = await new Promise<boolean>((answer) => setDownload({ purpose, mb, answer }));
      setDownload(null);
      if (!ok) return null;
    }
    return missing;
  }

  async function convert() {
    const missing = await confirmDownloads();
    if (!missing) return;
    const ac = new AbortController();
    abort.current = ac;
    dispatch({ type: 'start' });
    const out: OutputFile[] = [];
    let current = '';
    try {
      // The office worker fetches its own files; the AI files are saved here, so the engine then reads them from the cache.
      const ai = missing.filter((id) => id.startsWith('ai-'));
      if (ai.length) {
        const total = (await Promise.all(ai.map((id) => engineDownloadMB(id)))).reduce((a, b) => a + b, 0);
        let got = 0;
        for (const id of ai)
          await cacheEngine(id, (n) => {
            got += n;
            dispatch({ type: 'progress', key: `${todo[0].from}:0`, value: 0, label: `Downloading ${Math.min(total, Math.round(got / 1e6))} of ${total} MB` });
          });
      }
      for (const g of todo) {
        current = g.from;
        const r = resolve(g)!;
        checkSize(g.files, r.maxMB);
        const opts = withDefaults(r.options, g.options);
        if (r.kind === 'action') {
          const batches = r.action.multiple ? [g.files] : g.files.map((f) => [f]);
          for (const [i, batch] of batches.entries()) {
            const key = `${g.from}:${i}`;
            const label = batches.length > 1 ? `File ${i + 1} of ${batches.length}` : undefined;
            const done = await runJob(r.action.engine, { kind: 'action', action: r.action.id, from: g.from, files: await Promise.all(batch.map(toInput)), options: opts }, (v, l) => dispatch({ type: 'progress', key, value: v, label: l ?? label }), ac.signal);
            // One file in, one file out: that's a saving worth showing.
            if (r.action.showSaving && !r.action.multiple && done.length === 1) done[0].sourceBytes = batch[0].size;
            out.push(...done);
          }
        } else if (r.pair.batch) {
          const key = `${g.from}:0`;
          out.push(...(await convertPair(r.pair, await Promise.all(g.files.map(toInput)), opts, (v, l) => dispatch({ type: 'progress', key, value: v, label: l }), ac.signal)));
        } else {
          for (const [i, f] of g.files.entries()) {
            const key = `${g.from}:${i}`;
            const label = g.files.length > 1 ? `Converting ${i + 1} of ${g.files.length}` : undefined;
            out.push(...(await convertPair(r.pair, [await toInput(f)], opts, (v, l) => dispatch({ type: 'progress', key, value: v, label: l ?? label }), ac.signal)));
          }
        }
      }
      const names = dedupe(out.map((f) => f.name));
      dispatch({ type: 'finish', results: out.map((f, i) => ({ ...f, name: names[i] })) });
    } catch (e) {
      const err = toConvertError(e);
      dispatch({ type: 'fail', code: err.code, message: err.message, from: current });
    } finally {
      abort.current = null;
    }
  }

  const downloadAll = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(zipAll(state.results));
    a.download = `burrow-${state.results.length}-files.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
  };

  const withOptions = groups.filter((g) => (resolve(g)?.options.length ?? 0) > 0);
  const notes = todo.map((g) => resolve(g)!.note).filter(Boolean) as string[];
  const first = todo[0] && resolve(todo[0]);
  const toExt = first?.kind === 'action' ? dotExt(actionOutput(first.action, todo[0].from)) : todo[0]?.target && dotExt(todo[0].target);
  const fromExt = groups.length ? groups.map((g) => (g.from === 'unknown' ? '?' : dotExt(g.from))).slice(0, 2).join(' ') : undefined;
  const untargeted = groups.filter((g) => g.from !== 'unknown' && !g.target);
  const tooMany = todo.filter((g) => { const r = resolve(g); return r?.kind === 'action' && r.action.single && g.files.length > 1; });
  // A panel (e.g. Organize's page grid) must have produced its result before there's anything to apply.
  // The run button names the job: "Sign PDF", "Compress 4 files"; a mix of jobs is a plain "Convert".
  const verbs = new Set(todo.map((g) => { const r = resolve(g); return r?.kind === 'action' ? (r.action.cta ?? r.action.label) : 'Convert'; }));
  const verb = verbs.size === 1 ? [...verbs][0] : 'Convert';
  const runLabel = fileCount > 1 ? `${verb} ${fileCount} files` : verb;
  const isTool = first?.kind === 'action';
  const hasPanel = todo.some((g) => !!panelOf(g));
  const incomplete = todo.some((g) => {
    const panel = panelOf(g);
    return !!panel && g.options[panel.requires] == null;
  });

  const optionsBody = withOptions.map((g) => (
    <div key={g.from} className="flex flex-col gap-3">
      {withOptions.length > 1 && <p className="font-semibold text-ink-soft">{dotExt(g.from)} files</p>}
      <OptionsForm fields={resolve(g)!.options} values={g.options} onChange={(key, value) => dispatch({ type: 'setOption', from: g.from, key, value })} />
    </div>
  ));

  const actionBar = stage !== 'empty' && (
    <div className={cn('z-20 flex flex-col gap-3', !wide && 'fixed inset-x-3 bottom-[calc(var(--tabbar)+0.25rem)] mx-auto max-w-md gap-2 [&_button]:shadow-panel dark:[&_button]:shadow-none')}>
      {stage === 'ready' && notes.length > 0 && (
        <p className={cn('flex gap-2 text-sm text-ink-soft', !wide && 'rounded-chip border border-thread bg-surface/95 px-3 py-2 backdrop-blur-xl')}>
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {notes[0]}
        </p>
      )}
      <div className="flex gap-2">
        {!wide && stage === 'ready' && withOptions.length > 0 && (
          <Button variant="secondary" size="lg" onClick={() => setSheetOpen(true)} aria-label="Options">
            <SlidersHorizontal className="size-5" aria-hidden />
          </Button>
        )}
        {stage === 'ready' && (
          <Button size="lg" className="flex-1" data-testid="run" disabled={!fileCount || tooMany.length > 0 || incomplete} onClick={convert}>
            {runLabel}
          </Button>
        )}
        {stage === 'running' && (
          <Button size="lg" variant="secondary" className="flex-1" onClick={() => abort.current?.abort()}>
            Cancel
          </Button>
        )}
        {stage === 'done' && (
          <>
            {state.results.length > 1 && (
              <Button size="lg" className="flex-1" onClick={downloadAll}>
                Download all (.zip)
              </Button>
            )}
            <Button size="lg" variant={state.results.length > 1 ? 'secondary' : 'primary'} className={state.results.length > 1 ? '' : 'flex-1'} onClick={() => dispatch({ type: 'reset' })}>
              <RotateCcw className="size-4" aria-hidden /> {state.results.length > 1 || isTool ? 'Start over' : 'Convert another file'}
            </Button>
          </>
        )}
      </div>
    </div>
  );

  const filesPart = (g: Group) => {
    const r = resolve(g);
    return (
      <FileList
        key={'f' + g.from}
        group={g}
        ordered={r?.kind === 'action' && !!r.action.multiple}
        disabled={stage === 'running'}
        onRemove={(index) => dispatch({ type: 'remove', from: g.from, index })}
        onMove={(index, by) => dispatch({ type: 'move', from: g.from, index, by })}
      />
    );
  };

  /**
   * A tool's own controls (signature, page marks, form). Always in the main column, under a key that doesn't change
   * with the screen width, and kept mounted (but inert) while running: a failed run comes back to the work as it was.
   */
  const panelPart = (g: Group) => {
    const r = resolve(g);
    const panel = panelOf(g);
    if (r?.kind !== 'action' || !panel || stage === 'done') return null;
    const { action } = r;
    return (
      <section
        key={'p' + g.from + action.id}
        aria-label={action.label}
        inert={stage === 'running'}
        className={cn('rounded-panel border border-thread bg-surface p-4 shadow-panel transition-opacity sm:p-6 dark:shadow-none', stage === 'running' && 'opacity-60')}
      >
        {action.single && g.files.length > 1 ? (
          <p className="text-ink-soft">{action.label} works on one file at a time. Remove the others, or pick a different tool.</p>
        ) : (
          <panel.component files={g.files} options={g.options} setOption={(key, value) => dispatch({ type: 'setOption', from: g.from, key, value })} />
        )}
      </section>
    );
  };

  const settingsPart = (g: Group) => {
    const err = state.error?.from === g.from ? state.error : undefined;
    const needsPassword = err && (err.code === 'password-required' || err.code === 'wrong-password');
    return (
      <div key={'s' + g.from} className="flex flex-col gap-4">
        {g.from === 'unknown' ? (
          <p className="text-ink-soft">
            We can't read this file type yet. See <a className="font-semibold text-mulberry-600 underline" href="/formats">every format Burrow supports</a>.
          </p>
        ) : (
          stage !== 'done' && (
            <fieldset disabled={stage === 'running'} className="contents">
              <TargetPicker group={g} toolsFirst={initialAction !== undefined} onPick={(target) => dispatch({ type: 'setTarget', from: g.from, target })} />
            </fieldset>
          )
        )}
        {err && err.code !== 'cancelled' && (
          <div role="alert" className="rounded-chip border border-ember/40 p-4 text-ember">
            <p className="font-semibold">{err.code === 'unknown' ? messageFor('unknown') : err.message}</p>
            {needsPassword && (
              <div className="mt-3 flex flex-col gap-3 text-mulberry">
                <OptionsForm fields={[PASSWORD]} values={g.options} onChange={(key, value) => dispatch({ type: 'setOption', from: g.from, key, value })} />
                <Button onClick={convert}>Try again</Button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={cn('grid gap-6', groups.length > 0 && 'md:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)]', !wide && stage !== 'empty' && 'pb-40')}>
      {download && <EngineDownload purpose={download.purpose} sizeMB={download.mb} onConfirm={() => download.answer(true)} onCancel={() => download.answer(false)} />}
      <div className="flex min-w-0 flex-col gap-5">
        <DropZone stage={stage} compact={hasPanel && stage !== 'done'} fromExt={fromExt} toExt={toExt} progress={progress} label={state.label ?? (isTool ? 'Working' : undefined)} dragging={dragging} hint={hint} onFiles={addFiles} pickerRef={pickerRef} />
        {stage === 'done' ? (
          <Results files={state.results} />
        ) : (
          // One flat, keyed list: a panel keeps its place (and its state) when the layout switches at the breakpoint.
          groups.flatMap((g) => [filesPart(g), !wide && settingsPart(g), panelPart(g)])
        )}
      </div>

      {groups.length > 0 && (
        <aside className={cn('flex flex-col gap-6', wide && 'md:sticky md:top-20 md:max-h-[calc(100dvh-6rem)] md:self-start md:overflow-y-auto md:overscroll-contain md:p-1 md:-m-1')} aria-label="Conversion settings">
          {wide && stage !== 'done' && groups.map(settingsPart)}
          {wide && stage === 'ready' && withOptions.length > 0 && (
            <Sheet open onClose={() => {}} title="Options">{optionsBody}</Sheet>
          )}
          {untargeted.length > 0 && stage === 'ready' && todo.length > 0 && (
            <p className="text-sm text-ink-soft">
              {untargeted.map((g) => dotExt(g.from)).join(', ')} files won't be converted until you pick a format for them.
            </p>
          )}
          {wide && actionBar}
        </aside>
      )}

      {!wide && actionBar}
      {!wide && (
        <Sheet open={sheetOpen && stage === 'ready'} onClose={() => setSheetOpen(false)} title="Options">
          <div className="flex flex-col gap-6 pb-2">{optionsBody}</div>
        </Sheet>
      )}
    </div>
  );
}
