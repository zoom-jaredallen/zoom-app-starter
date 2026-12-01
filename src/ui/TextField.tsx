'use client';

import { useId, type ComponentPropsWithRef, type ReactNode } from 'react';

type FieldOptions = { label: string; hint?: string; error?: string };

function useField({ id, description, error, hint }: FieldOptions & { id?: string; description?: string }) {
  const generated = useId();
  const fieldId = id ?? generated;
  const messageId = `${fieldId}-message`;
  const describedBy = [description, error || hint ? messageId : undefined].filter(Boolean).join(' ');
  return { fieldId, messageId, describedBy: describedBy || undefined };
}

function Field({ label, hint, error, fieldId, messageId, children }: FieldOptions & {
  fieldId: string; messageId: string; children: ReactNode;
}) {
  return <div className="zoom-field">
    <label htmlFor={fieldId}>{label}</label>
    {children}
    {error || hint ? <span className="zoom-field-message" data-error={Boolean(error)} id={messageId}>
      {error || hint}
    </span> : null}
  </div>;
}

export function TextField({ label, hint, error, id, className,
  'aria-describedby': description, ...props }: FieldOptions & ComponentPropsWithRef<'input'>) {
  const field = useField({ label, hint, error, id, description });
  return <Field label={label} hint={hint} error={error} {...field}>
    <input {...props} id={field.fieldId} aria-describedby={field.describedBy}
      aria-invalid={error ? true : props['aria-invalid']}
      className={['zoom-field-control', className].filter(Boolean).join(' ')} />
  </Field>;
}

export function TextArea({ label, hint, error, id, className, rows = 3,
  'aria-describedby': description, ...props }: FieldOptions & ComponentPropsWithRef<'textarea'>) {
  const field = useField({ label, hint, error, id, description });
  return <Field label={label} hint={hint} error={error} {...field}>
    <textarea {...props} id={field.fieldId} aria-describedby={field.describedBy} rows={rows}
      aria-invalid={error ? true : props['aria-invalid']}
      className={['zoom-field-control', className].filter(Boolean).join(' ')} />
  </Field>;
}
