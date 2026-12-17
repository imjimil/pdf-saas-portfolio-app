import { useId } from 'react';
import type { OptionField, Options } from '../convert/types';
import { cn } from '../lib/cn';

export const inputClass = 'h-12 w-full rounded-[0.875rem] border border-thread bg-silk px-4 text-mulberry placeholder:text-ink-soft focus-visible:border-mulberry-600';

export const withDefaults = (fields: OptionField[] = [], opts: Options = {}): Options =>
  ({ ...Object.fromEntries(fields.map((f) => [f.key, f.default])), ...opts });

function Field({ field, value, onChange }: { field: OptionField; value: unknown; onChange: (v: unknown) => void }) {
  const id = useId();
  const help = field.help && <p id={id + 'h'} className="mt-1 text-sm text-ink-soft">{field.help}</p>;
  const described = field.help ? id + 'h' : undefined;

  if (field.type === 'toggle') {
    const on = Boolean(value);
    return (
      <div className="flex items-start justify-between gap-4">
        <div>
          <span id={id} className="font-semibold">{field.label}</span>
          {help}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby={id}
          aria-describedby={described}
          onClick={() => onChange(!on)}
          className={cn('relative h-8 w-13 shrink-0 cursor-pointer rounded-full transition-colors my-1.5', on ? 'bg-mulberry' : 'bg-thread')}
        >
          <span className={cn('absolute top-1 left-1 size-6 rounded-full bg-silk shadow transition-transform duration-200', on && 'translate-x-5')} />
        </button>
      </div>
    );
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex justify-between font-semibold">
        {field.label}
        {field.type === 'range' && <span className="font-normal text-ink-soft">{String(value)}</span>}
      </label>
      {field.type === 'select' ? (
        <select id={id} value={String(value)} onChange={(e) => onChange(e.target.value)} aria-describedby={described} className={inputClass}>
          {field.choices?.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      ) : field.type === 'range' ? (
        <input id={id} type="range" min={field.min} max={field.max} step={field.step ?? 1} value={Number(value)} onChange={(e) => onChange(Number(e.target.value))} aria-describedby={described} className="h-11 w-full accent-[var(--color-mulberry)]" />
      ) : (
        <input
          id={id}
          type={field.type === 'password' ? 'password' : 'text'}
          inputMode={field.type === 'pages' ? 'numeric' : undefined}
          autoComplete={field.type === 'password' ? 'off' : undefined}
          placeholder={field.type === 'pages' ? 'e.g. 1-3, 5' : undefined}
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={described}
          className={inputClass}
        />
      )}
      {help}
    </div>
  );
}

export function OptionsForm({ fields, values, onChange }: { fields: OptionField[]; values: Options; onChange: (key: string, v: unknown) => void }) {
  const v = withDefaults(fields, values);
  return (
    <div className="flex flex-col gap-5">
      {fields.map((f) => <Field key={f.key} field={f} value={v[f.key]} onChange={(x) => onChange(f.key, x)} />)}
    </div>
  );
}
