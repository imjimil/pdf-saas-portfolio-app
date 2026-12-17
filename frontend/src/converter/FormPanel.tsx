import { useEffect, useId, useRef, useState } from 'react';
import type { FieldInfo, FieldValue } from '../engines/pdf/ops';
import { toConvertError } from '../convert/errors';
import { runJob } from '../convert/runner';
import { Mark } from '../brand/Logo';
import { inputClass } from './OptionsForm';
import { PdfPassword, isPasswordError } from './PageGrid';
import type { PanelProps } from './panels';

interface ControlProps {
  field: FieldInfo;
  value: FieldValue;
  onChange: (value: FieldValue) => void;
}

/** One PDF form field as an ordinary web input, labelled with the field's own label. */
function Control({ field, value, onChange }: ControlProps) {
  const id = useId();
  const common = { id, disabled: field.readOnly, className: inputClass };

  if (field.type === 'checkbox')
    return (
      <label className="inline-flex min-h-11 items-center gap-3 font-semibold">
        <input type="checkbox" disabled={field.readOnly} checked={value === true} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-mulberry" />
        {field.label}
      </label>
    );

  if (field.type === 'radio')
    return (
      <fieldset disabled={field.readOnly} className="flex flex-col gap-1">
        <legend className="mb-1.5 font-semibold">{field.label}</legend>
        {field.options!.map((option) => (
          <label key={option} className="inline-flex min-h-11 items-center gap-3">
            <input type="radio" name={id} checked={value === option} onChange={() => onChange(option)} className="size-5 accent-mulberry" />
            {option}
          </label>
        ))}
      </fieldset>
    );

  const label = <label htmlFor={id} className="mb-1.5 block font-semibold">{field.label}</label>;

  if (field.type === 'list')
    return (
      <div>
        {label}
        <select {...common} multiple size={Math.min(6, field.options!.length)} className={`${inputClass} h-auto py-2`} value={value as string[]} onChange={(e) => onChange([...e.target.selectedOptions].map((o) => o.value))}>
          {field.options!.map((option) => <option key={option}>{option}</option>)}
        </select>
      </div>
    );

  if (field.type === 'dropdown' && field.editable)
    return (
      <div>
        {label}
        <input {...common} list={`${id}-choices`} value={String(value)} onChange={(e) => onChange(e.target.value)} />
        <datalist id={`${id}-choices`}>{field.options!.map((option) => <option key={option} value={option} />)}</datalist>
      </div>
    );

  if (field.type === 'dropdown')
    return (
      <div>
        {label}
        <select {...common} value={String(value)} onChange={(e) => onChange(e.target.value)}>
          <option value="" />
          {field.options!.map((option) => <option key={option}>{option}</option>)}
        </select>
      </div>
    );

  return (
    <div>
      {label}
      {field.multiline ? (
        <textarea {...common} rows={3} className={`${inputClass} h-auto py-3`} value={String(value)} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input {...common} type="text" value={String(value)} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

/** Fill in form: the PDF's fields as a normal web form. The answers are the `fields` option. */
export function FormPanel({ files, options, setOption }: PanelProps) {
  const file = files[0];
  const password = options.password as string | undefined;
  const [fields, setFields] = useState<FieldInfo[]>();
  const [values, setValues] = useState<Record<string, FieldValue>>({});
  // Answers already typed (kept by the converter) win over what the PDF holds, so reloading the fields never loses them.
  const typed = useRef(options.fields as Record<string, FieldValue> | undefined);
  typed.current = options.fields as Record<string, FieldValue> | undefined;
  const [error, setError] = useState<{ code: string; message: string }>();

  useEffect(() => {
    let live = true;
    setFields(undefined);
    setError(undefined);
    file
      .arrayBuffer()
      .then((bytes) => runJob('pdf', { kind: 'action', action: 'form-fields', from: 'pdf', files: [{ name: file.name, bytes }], options: { password } }, () => {}))
      .then(
        ([out]) => {
          if (!live) return;
          const list: FieldInfo[] = JSON.parse(new TextDecoder().decode(out.bytes));
          setValues(Object.fromEntries(list.map((f) => [f.name, typed.current?.[f.name] ?? f.value])));
          setFields(list);
        },
        (e) => live && setError(toConvertError(e)),
      );
    return () => void (live = false);
  }, [file, password]);

  const report = useRef(setOption);
  report.current = setOption;
  useEffect(() => report.current('fields', fields?.length ? values : undefined), [fields, values]);

  if (isPasswordError(error)) return <PdfPassword error={error!} initial={password} onSubmit={(v) => setOption('password', v)} />;
  if (error) return <p className="text-ember">{error.message}</p>;
  if (!fields)
    return (
      <p className="flex items-center gap-2 text-ink-soft">
        <Mark size={22} spinning /> Loading form…
      </p>
    );
  if (!fields.length) return <p className="text-ink-soft">This PDF has no fillable fields.</p>;

  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-lg">
        Form fields <span className="text-base font-normal text-ink-soft">· {fields.length}</span>
      </h3>
      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        {fields.map((field) => (
          // Long answers and choice lists get the full width; short ones sit two to a row on wider screens.
          <div key={field.name} className={field.multiline || field.type === 'radio' || field.type === 'list' ? 'sm:col-span-2' : undefined}>
            <Control field={field} value={values[field.name]} onChange={(v) => setValues((current) => ({ ...current, [field.name]: v }))} />
          </div>
        ))}
      </div>
    </div>
  );
}
