import { Link } from 'react-router';
import { Combine, Crop, Eraser, EyeOff, FileText, LayoutGrid, ListOrdered, Lock, LockOpen, MapPinOff, Minimize2, PenLine, RotateCw, Scaling, Scissors, Sparkles, Stamp, TextCursorInput, type LucideIcon } from 'lucide-react';
import { ACTIONS } from '../convert/pairs';
import type { Action } from '../convert/types';
import { cn } from '../lib/cn';

export const ACTION_ICONS: Record<string, LucideIcon> = {
  merge: Combine,
  split: Scissors,
  organize: LayoutGrid,
  sign: PenLine,
  redact: EyeOff,
  'fill-form': TextCursorInput,
  compress: Minimize2,
  protect: Lock,
  unlock: LockOpen,
  watermark: Stamp,
  'page-numbers': ListOrdered,
  resize: Scaling,
  crop: Crop,
  'compress-image': Minimize2,
  'strip-metadata': MapPinOff,
  rotate: RotateCw,
  'remove-background': Eraser,
  upscale: Sparkles,
};

/** The one card look for things you can open: an icon tile, a name, one line of what it does. */
export const tileClass =
  'group flex h-full items-center gap-4 rounded-[1.25rem] border border-thread bg-surface p-4 transition-[border-color,transform] duration-150 hover:border-mulberry-600 active:scale-[0.98]';

export function IconTile({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span aria-hidden className={cn('grid size-11 shrink-0 place-items-center rounded-xl bg-thread text-mulberry', className)}>
      <Icon className="size-5" />
    </span>
  );
}

export const toolHref = (a: Action) => `/${a.page}?action=${a.id}`;

const NAV_LABEL = { pdf: 'PDF tools', image: 'Image tools' } as const;

/** A tools page's actions as a card grid, or (`compact`) a single scrollable row of pills for switching tools. */
export function ToolGrid({ page, current, compact }: { page: 'pdf' | 'image'; current?: string; compact?: boolean }) {
  return (
    <nav aria-label={NAV_LABEL[page]}>
      <ul className={compact ? '-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0' : 'grid gap-3 sm:grid-cols-2 lg:grid-cols-4'}>
        {ACTIONS.filter((a) => a.page === page).map((a) => {
          const Icon = ACTION_ICONS[a.id] ?? FileText;
          const on = a.id === current;
          return (
            <li key={a.id} className={compact ? 'shrink-0' : undefined}>
              <Link
                to={toolHref(a)}
                aria-current={on ? 'page' : undefined}
                className={
                  compact
                    ? cn('inline-flex h-11 items-center gap-2 rounded-full border px-4 font-semibold whitespace-nowrap', on ? 'border-mulberry bg-mulberry text-silk' : 'border-thread bg-surface hover:border-mulberry-600')
                    : tileClass
                }
              >
                {compact ? <Icon className="size-4" aria-hidden /> : <IconTile icon={Icon} />}
                {compact ? (
                  a.label
                ) : (
                  <span className="min-w-0">
                    <span className="block font-semibold">{a.label}</span>
                    <span className="block text-[0.95rem] leading-snug text-ink-soft">{a.summary}</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
