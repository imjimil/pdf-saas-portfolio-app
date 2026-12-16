import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useIsWide } from '../lib/useMediaQuery';

/**
 * Phone: a modal bottom sheet (native <dialog>: focus trap, Esc, inert background).
 * Tablet/desktop: rendered inline as a side panel by the caller's layout.
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const wide = useIsWide();
  const ref = useRef<HTMLDialogElement>(null);
  const startY = useRef<number | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d || wide) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open, wide]);

  if (wide) {
    return open ? (
      <section aria-label={title} className="rounded-panel border border-thread bg-surface p-6">
        <h2 className="mb-4 text-xl">{title}</h2>
        {children}
      </section>
    ) : null;
  }

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="mx-0 mt-auto mb-0 max-h-[88dvh] w-full max-w-none rounded-t-panel border-0 bg-surface p-0 text-mulberry backdrop:bg-[#170D17]/45 open:animate-[sheet-in_280ms_var(--ease-out-soft)]"
    >
      <div
        className="safe-bottom px-5 pt-2"
        onTouchStart={(e) => (startY.current = e.touches[0].clientY)}
        onTouchEnd={(e) => {
          if (startY.current !== null && e.changedTouches[0].clientY - startY.current > 80) onClose();
          startY.current = null;
        }}
      >
        <div aria-hidden className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-thread" />
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 cursor-pointer place-items-center rounded-full hover:bg-thread">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
