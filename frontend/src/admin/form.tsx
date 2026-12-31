import { cloneElement, useEffect, useId, useState, type ChangeEvent, type ReactElement, type ReactNode } from 'react';
import { ApiError } from '@/api/client';
import { LangMark } from './LangTexts';

/** Field-level errors from a 400 response, keyed by field name. */
export const fieldErrors = (err: unknown): Record<string, string> => (err instanceof ApiError && err.fields ? err.fields : {});

export const rupeesInput = (paise: number | null | undefined) => (paise == null ? '' : String(paise / 100));

/** A titled group of fields; the title sits beside the fields on wide screens. */
export function FormSection({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section className="form-section">
      <div className="form-section-head">
        <h3>{title}</h3>
        {hint && <p>{hint}</p>}
      </div>
      <div className="row g-3">{children}</div>
    </section>
  );
}

/**
 * Label, control, hint and error, linked for screen readers. Pass a function when the control is wrapped.
 * `bilingual`: the field has a Hindi and an English text. `group`: several controls share the label.
 */
export function Field({
  label,
  hint,
  error,
  required,
  bilingual,
  group,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  bilingual?: boolean;
  group?: boolean;
  className?: string;
  children: ReactNode | ((id: string) => ReactNode);
}) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  const text = (
    <>
      {label}
      {required && ' *'}
      {bilingual && <LangMark />}
    </>
  );
  // A single control gets the id, the error state and its descriptions.
  const control = () => {
    const only = children as ReactElement;
    return cloneElement(only, {
      id,
      'aria-describedby': describedBy,
      'aria-invalid': error ? true : undefined,
      className: `${only.props.className ?? 'form-control'}${error ? ' is-invalid' : ''}`,
    });
  };
  return (
    <div className={className} {...(group && { role: 'group', 'aria-labelledby': id })}>
      {group ? (
        <span className="form-label" id={id}>
          {text}
        </span>
      ) : (
        <label className="form-label" htmlFor={id}>
          {text}
        </label>
      )}
      {group ? (children as ReactNode) : typeof children === 'function' ? children(id) : control()}
      {hint && (
        <div className="form-text" id={`${id}-hint`}>
          {hint}
        </div>
      )}
      {error && (
        <div className="invalid-feedback d-block" id={`${id}-error`}>
          {error}
        </div>
      )}
    </div>
  );
}

export function Check({
  label,
  checked,
  onChange,
  className = '',
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={`form-check ${className}`.trim()}>
      <input className="form-check-input" type="checkbox" id={id} checked={checked} onChange={onChange} />
      <label className="form-check-label" htmlFor={id}>
        {label}
      </label>
    </div>
  );
}

/** File input with an image preview (current image or the newly chosen file). */
export function ImageInput({
  label,
  current,
  file,
  onFile,
  required,
  hint,
  error,
  accept = 'image/*',
}: {
  label: string;
  current?: string | null;
  file: File | null;
  onFile: (f: File | null) => void;
  required?: boolean;
  hint?: ReactNode;
  error?: string;
  accept?: string;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const shown = preview ?? current;
  return (
    <Field label={label} required={required} hint={hint} error={error}>
      {(id) => (
        <div className="d-flex align-items-center gap-3">
          {shown && <img src={shown} alt="" className="admin-thumb admin-thumb-lg" />}
          <input id={id} type="file" className="form-control" accept={accept} onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
        </div>
      )}
    </Field>
  );
}

/**
 * Server field errors that have no inline message next to an input (e.g. "workingHours.0.label"),
 * so the "check the highlighted fields" toast never points at nothing.
 */
export function FormErrors({ errors, shown = [], labels = {} }: { errors: Record<string, string>; shown?: string[]; labels?: Record<string, string> }) {
  const rest = Object.entries(errors).filter(([k]) => !shown.includes(k));
  if (rest.length === 0) return null;
  return (
    <div className="alert alert-danger small" role="alert">
      <ul className="mb-0 ps-3">
        {rest.map(([k, message]) => (
          <li key={k}>
            <strong>{labels[k] ?? k}:</strong> {message}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Cancel and Save for the bottom of a form dialog. */
export function FormActions({ save, busy, onCancel, onSave, disabled }: { save: string; busy: boolean; onCancel: () => void; onSave: () => void; disabled?: boolean }) {
  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={onCancel}>
        Cancel
      </button>
      <button type="button" className="btn btn-admin" disabled={busy || disabled} onClick={onSave}>
        {busy && <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>}
        {save}
      </button>
    </>
  );
}
