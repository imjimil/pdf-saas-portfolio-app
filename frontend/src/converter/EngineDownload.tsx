import { useEffect, useId, useRef } from 'react';
import { HardDriveDownload } from 'lucide-react';
import { Button } from '../ui/Button';

const lowMemory = () => ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 4;

/** Network check for skipping the prompt: only a known, non-cellular connection auto-confirms. */
export function autoConfirmDownload(): boolean {
  const type = (navigator as { connection?: { type?: string } }).connection?.type;
  return !!type && type !== 'cellular';
}

/** Asks once before a big engine download. A modal dialog on every screen size: it blocks the conversion. */
export function EngineDownload({ purpose, sizeMB, onConfirm, onCancel }: { purpose: string; sizeMB: number; onConfirm: () => void; onCancel: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useId();
  useEffect(() => void ref.current?.showModal(), []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={title}
      onCancel={(e) => (e.preventDefault(), onCancel())}
      className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-panel border-0 bg-surface p-6 text-mulberry backdrop:bg-[#170D17]/45"
    >
      <HardDriveDownload className="mb-3 size-7 text-mulberry-600" aria-hidden />
      <h2 id={title} className="mb-2 text-xl">One-time download</h2>
      <p className="text-ink-soft">
        Burrow needs a one-time {sizeMB} MB download to {purpose}. It's saved on this device, so next time it works offline.
      </p>
      {sizeMB >= 100 && <p className="mt-3 text-ink-soft">That's a big download, so Wi-Fi is best.</p>}
      {lowMemory() && <p className="mt-3 text-ink-soft">Works best on a computer: big files may be too much for this device's memory.</p>}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>Not now</Button>
        <Button onClick={onConfirm} autoFocus>Download {sizeMB} MB</Button>
      </div>
    </dialog>
  );
}
