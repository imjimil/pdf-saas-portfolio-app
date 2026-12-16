import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { dotExt } from '../formats/formats';
import type { Group } from './state';

export const formatSize = (b: number) =>
  b < 1024 ? `${b} B` : b < 1024 ** 2 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1024 ** 2).toFixed(b < 10 * 1024 ** 2 ? 1 : 0)} MB`;

const iconBtn = 'grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-ink-soft hover:bg-thread hover:text-mulberry disabled:opacity-30';

export function FileList({ group, ordered, disabled, onRemove, onMove }: {
  group: Group;
  ordered: boolean;
  disabled: boolean;
  onRemove: (i: number) => void;
  onMove: (i: number, by: -1 | 1) => void;
}) {
  return (
    <ul className="flex flex-col divide-y divide-thread rounded-panel border border-thread bg-surface">
      {group.files.map((f, i) => (
        <li key={`${f.name}-${i}`} className="flex min-h-14 items-center gap-2 py-1.5 pr-1.5 pl-4">
          <span className="ext w-14 shrink-0 text-[0.95rem] text-mulberry-600">{group.from === 'unknown' ? '?' : dotExt(group.from)}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{f.name}</span>
            <span className="text-sm text-ink-soft">{formatSize(f.size)}</span>
          </span>
          {ordered && (
            <>
              <button type="button" className={iconBtn} disabled={disabled || i === 0} onClick={() => onMove(i, -1)} aria-label={`Move ${f.name} up`}>
                <ArrowUp className="size-4" />
              </button>
              <button type="button" className={iconBtn} disabled={disabled || i === group.files.length - 1} onClick={() => onMove(i, 1)} aria-label={`Move ${f.name} down`}>
                <ArrowDown className="size-4" />
              </button>
            </>
          )}
          <button type="button" className={iconBtn} disabled={disabled} onClick={() => onRemove(i)} aria-label={`Remove ${f.name}`}>
            <X className="size-4" />
          </button>
        </li>
      ))}
    </ul>
  );
}
