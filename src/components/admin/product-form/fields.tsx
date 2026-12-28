'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';

type ControlProps = { id: string; 'aria-invalid': true | undefined; 'aria-describedby': string | undefined };

export function Field({ label, hint, error, children }: {
  label: string;
  hint?: ReactNode;
  error?: string;
  children: (control: ControlProps) => ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="admin-form-group">
      <label className="admin-form-label" htmlFor={id}>{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': note ? `${id}-note` : undefined })}
      {note && <div id={`${id}-note`} className={error ? 'admin-field-error' : 'admin-form-hint'}>{note}</div>}
    </div>
  );
}

export function TextField({ label, value, onChange, hint, error, rows, ...input }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: ReactNode;
  error?: string;
  rows?: number;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => rows
        ? <textarea {...control} {...input} rows={rows} className="admin-input pf-textarea" value={value} onChange={(event) => onChange(event.target.value)} />
        : <input {...control} {...input} type="text" className="admin-input" value={value} onChange={(event) => onChange(event.target.value)} />}
    </Field>
  );
}

export function NumberField({ label, value, onChange, hint, error, prefix, step = '1', placeholder }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: ReactNode;
  error?: string;
  prefix?: string;
  step?: string;
  placeholder?: string;
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => (
        <div className={prefix ? 'pf-prefixed' : undefined}>
          {prefix && <span aria-hidden="true">{prefix}</span>}
          <input {...control} type="number" inputMode={step === '1' ? 'numeric' : 'decimal'} min="0" step={step} className="admin-input"
            value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
        </div>
      )}
    </Field>
  );
}

/** Native dialog: it traps focus and closes with Escape. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} className="pf-dialog" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <h2 id={titleId} className="admin-card-title">{title}</h2>
      {children}
    </dialog>
  );
}
