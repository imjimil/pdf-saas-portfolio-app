import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { actionsFor, targetsFor } from '../convert/pairs';
import { FAMILY_LABELS, FORMATS, dotExt, type Family } from '../formats/formats';
import { Chip } from '../ui/Chip';
import type { Group } from './state';

const SHOWN = 6;

const workOn = (from: string) =>
  from === 'pdf' ? 'PDF' : ['image', 'raw', 'vector'].includes(FORMATS[from]?.family) ? 'image' : 'file';

function TargetChip({ id, selected, onPick }: { id: string; selected: boolean; onPick: () => void }) {
  return (
    <Chip selected={selected} onClick={onPick} className="flex-col items-start gap-0 px-4 py-2.5">
      <span className="ext text-xl leading-tight">{dotExt(id)}</span>
      <span className={selected ? 'text-[0.8rem] text-silk/80' : 'text-[0.8rem] text-ink-soft'}>{FORMATS[id]?.label}</span>
    </Chip>
  );
}

export function TargetPicker({ group, onPick }: { group: Group; onPick: (target: string) => void }) {
  const [all, setAll] = useState(false);
  const targets = targetsFor(group.from);
  const actions = actionsFor(group.from);
  const n = group.files.length;
  const heading = `Turn ${n === 1 ? 'it' : `${n} ${dotExt(group.from)} files`} into`;

  if (!targets.length && !actions.length)
    return <p className="text-ink-soft">No conversions for {dotExt(group.from)} files yet.</p>;

  const families = new Map<Family, string[]>();
  for (const p of targets) {
    const fam = FORMATS[p.to].family;
    families.set(fam, [...(families.get(fam) ?? []), p.to]);
  }
  const top = targets.slice(0, SHOWN).map((p) => p.to);

  return (
    <div className="flex flex-col gap-4">
      {targets.length > 0 && (
        <div>
          <h3 className="mb-3 text-lg">{heading}</h3>
          {!all ? (
            <div className="flex flex-wrap gap-2">
              {top.map((id) => (
                <TargetChip key={id} id={id} selected={group.target === id} onPick={() => onPick(id)} />
              ))}
              {/* A chosen target outside the top list stays visible. */}
              {group.target && !group.target.startsWith('action:') && !top.includes(group.target) && (
                <TargetChip id={group.target} selected onPick={() => {}} />
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {[...families].map(([fam, ids]) => (
                <div key={fam}>
                  <p className="mb-2 text-sm font-semibold text-ink-soft">{FAMILY_LABELS[fam]}</p>
                  <div className="flex flex-wrap gap-2">
                    {ids.map((id) => (
                      <TargetChip key={id} id={id} selected={group.target === id} onPick={() => onPick(id)} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
          {targets.length > SHOWN && (
            <button
              type="button"
              onClick={() => setAll(!all)}
              aria-expanded={all}
              className="mt-3 inline-flex h-11 cursor-pointer items-center gap-1 rounded-full px-3 font-semibold text-mulberry-600 hover:bg-thread"
            >
              {all ? 'Fewer formats' : `All formats (${targets.length})`}
              <ChevronDown className={all ? 'size-4 rotate-180' : 'size-4'} aria-hidden />
            </button>
          )}
        </div>
      )}
      {actions.length > 0 && (
        <div>
          <h3 className="mb-3 text-lg">Or work on the {workOn(group.from)}</h3>
          <div className="flex flex-wrap gap-2">
            {actions.map((a) => (
              <Chip key={a.id} selected={group.target === `action:${a.id}`} onClick={() => onPick(`action:${a.id}`)}>
                {a.label}
              </Chip>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
