import type { ComponentPropsWithoutRef } from 'react';
import { cn } from '../lib/cn';

export function Chip({ selected, className, children, ...p }: ComponentPropsWithoutRef<'button'> & { selected?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        'relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-chip border px-4 py-2 text-left transition-[background-color,border-color,transform] duration-150 active:scale-[0.97]',
        selected
          ? 'border-mulberry bg-mulberry text-silk'
          : 'border-thread bg-surface text-mulberry hover:border-mulberry-600',
        className,
      )}
      {...p}
    >
      {children}
      {selected && <span aria-hidden className="absolute -top-1 -right-1 size-3 rounded-full bg-marigold ring-2 ring-silk" />}
    </button>
  );
}
