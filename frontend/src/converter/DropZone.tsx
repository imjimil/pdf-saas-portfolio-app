import { useId, useRef } from 'react';
import { Camera, Plus } from 'lucide-react';
import { Mark } from '../brand/Logo';
import { Button } from '../ui/Button';
import { cn } from '../lib/cn';
import { useMediaQuery } from '../lib/useMediaQuery';
import type { Stage } from './state';

interface Props {
  stage: Stage;
  fromExt?: string;
  toExt?: string;
  progress: number;
  label?: string;
  dragging: boolean;
  /** Smaller once files are in, so a tool's own controls (a page to sign, a form) sit near the top. */
  compact?: boolean;
  /** What to add, in the empty state; defaults to the general list. */
  hint?: string;
  onFiles: (files: File[]) => void;
  pickerRef: React.RefObject<HTMLInputElement | null>;
}

/**
 * The one orchestrated moment: silk threads wrap the file in step with real progress,
 * then the shell parts and the extension widens into its new form.
 */
export function DropZone({ stage, fromExt, toExt, progress, label, dragging, compact, hint, onFiles, pickerRef }: Props) {
  const camRef = useRef<HTMLInputElement>(null);
  const coarse = useMediaQuery('(pointer: coarse)');
  const empty = stage === 'empty';
  const running = stage === 'running';
  const done = stage === 'done';
  const shown = done ? toExt : fromExt;

  const take = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) onFiles([...e.target.files]);
    e.target.value = '';
  };

  return (
    <div
      className={cn(
        'relative isolate overflow-hidden rounded-[2.5rem] border bg-surface transition-[border-color,transform,box-shadow] duration-300',
        'shadow-panel dark:shadow-none',
        dragging ? 'scale-[1.01] border-mulberry-600' : 'border-thread',
        empty ? 'min-h-[19rem] md:min-h-[24rem]' : compact ? 'min-h-[8.5rem] rounded-[2rem]' : 'min-h-[13rem] md:min-h-[17rem]',
      )}
    >
      <Threads progress={running ? progress : done ? 1 : 0} active={running || done} />
      <span
        aria-hidden
        className={cn(
          'absolute top-0 left-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-marigold transition-transform duration-500 ease-out-soft',
          done ? 'scale-100' : 'scale-0',
        )}
      />

      <input ref={pickerRef} type="file" name="files" multiple className="sr-only" tabIndex={-1} aria-hidden onChange={take} />
      <input ref={camRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={take} />

      <div className={cn('relative flex min-h-[inherit] flex-col items-center justify-center text-center', compact && !empty ? 'gap-2 px-5 py-5' : 'gap-5 px-6 py-10')}>
        {empty ? (
          <>
            <Mark size={64} className="text-mulberry" />
            <div>
              <p className="font-display text-2xl font-semibold tracking-[-0.015em]">{coarse ? 'Add your files' : 'Drop files here'}</p>
              <p className="mt-1 text-ink-soft">{hint ?? 'PDFs, Word, images, spreadsheets and more. Or paste them.'}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <Button size="lg" onClick={() => pickerRef.current?.click()}>
                Choose files
              </Button>
              {coarse && (
                <Button size="lg" variant="secondary" onClick={() => camRef.current?.click()}>
                  <Camera className="size-5" aria-hidden /> Take photo
                </Button>
              )}
            </div>
          </>
        ) : (
          <>
            <p
              aria-hidden
              className={cn('ext leading-none tracking-[-0.035em] transition-[font-stretch,opacity] duration-700 ease-out-soft', compact ? 'text-[clamp(2.5rem,9vw,3.75rem)]' : 'text-[clamp(3.5rem,14vw,7rem)]')}
              style={{ fontStretch: running ? '75%' : '100%' }}
            >
              {shown}
            </p>
            <div className={compact ? 'min-h-11' : 'min-h-12'} aria-live="polite">
              {running && <p className="font-semibold">{label ?? 'Converting'} · {Math.round(progress * 100)}%</p>}
              {done && <p className="font-semibold text-leaf">Done. Your files are ready.</p>}
              {stage === 'ready' && (
                <Button variant="ghost" onClick={() => pickerRef.current?.click()}>
                  <Plus className="size-4" aria-hidden /> Add more files
                </Button>
              )}
            </div>
            {running && (
              <progress className="sr-only" value={progress} max={1} aria-label="Conversion progress" />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Threads({ progress, active }: { progress: number; active: boolean }) {
  const paths = ['M-5 30 C 30 46, 70 46, 105 30', 'M-5 70 C 30 86, 70 86, 105 70'];
  const id = useId();
  return (
    <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 size-full">
      {/* Each silk thread is revealed by a clip that sweeps across, one from each side. */}
      <defs>
        {[0, 1].map((i) => (
          <clipPath key={i} id={`${id}${i}`}>
            <rect
              width="100"
              height="100"
              className="transition-transform duration-500 ease-out-soft"
              style={{ transform: `scaleX(${progress})`, transformOrigin: i ? '100% 0' : '0 0', transformBox: 'view-box' }}
            />
          </clipPath>
        ))}
      </defs>
      {/* Threads only appear while wrapping a file; at rest they read as stray lines. */}
      {active &&
        paths.map((d) => (
          <path key={d} d={d} fill="none" stroke="var(--color-thread)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        ))}
      {active &&
        paths.map((d, i) => (
          <path key={'p' + d} d={d} clipPath={`url(#${id}${i})`} fill="none" stroke="var(--color-mulberry-600)" strokeWidth={2.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        ))}
    </svg>
  );
}
