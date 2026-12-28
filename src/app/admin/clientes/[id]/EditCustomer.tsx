'use client';

import { useRef, useState, useTransition, type FormEvent } from 'react';
import type { CustomerErrors, CustomerInput } from '@/lib/customers';
import { saveCustomer } from '../actions';

const FIELDS: { name: keyof CustomerInput; label: string; type: string; hint?: string }[] = [
  { name: 'firstName', label: 'Nombre', type: 'text' },
  { name: 'lastName', label: 'Apellido', type: 'text' },
  { name: 'email', label: 'Email', type: 'email', hint: 'Con este email reconocemos a la persona cuando vuelve a comprar.' },
  { name: 'phone', label: 'Teléfono', type: 'tel', hint: 'Con código de área, por ejemplo 381 555 1234.' },
  { name: 'dni', label: 'DNI', type: 'text' },
];

export default function EditCustomer({ id, customer }: { id: number; customer: CustomerInput }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [errors, setErrors] = useState<CustomerErrors>({});
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  const open = () => {
    setErrors({});
    setError('');
    dialogRef.current?.showModal();
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input = Object.fromEntries(FIELDS.map(({ name }) => [name, String(form.get(name) ?? '')])) as CustomerInput;
    startTransition(async () => {
      try {
        const result = await saveCustomer(id, input);
        if (result.ok) return dialogRef.current?.close();
        setErrors(result.errors);
        setError(result.error ?? '');
      } catch {
        setError('No pudimos guardar los cambios. Probá de nuevo.');
      }
    });
  };

  return (
    <>
      <button type="button" className="admin-btn admin-btn-secondary admin-btn-sm" onClick={open}>Editar datos</button>
      <dialog ref={dialogRef} className="admin-dialog" aria-labelledby="edit-customer-title">
        {/* The key brings back the saved values after a change. */}
        <form key={JSON.stringify(customer)} className="admin-dialog-body" onSubmit={submit} noValidate>
          <h2 id="edit-customer-title" className="admin-dialog-title">Editar datos del cliente</h2>
          {FIELDS.map(({ name, label, type, hint }) => (
            <div key={name} className="admin-form-group">
              <label htmlFor={`customer-${name}`} className="admin-form-label">{label}</label>
              <input
                id={`customer-${name}`}
                name={name}
                type={type}
                defaultValue={customer[name]}
                className={`admin-input ${errors[name] ? 'admin-input--error' : ''}`}
                aria-invalid={Boolean(errors[name])}
                aria-describedby={errors[name] || hint ? `customer-${name}-help` : undefined}
              />
              {(errors[name] || hint) && (
                <p id={`customer-${name}-help`} className={errors[name] ? 'admin-field-error' : 'admin-field-help'}>{errors[name] ?? hint}</p>
              )}
            </div>
          ))}
          {error && <p className="admin-field-error" role="alert">{error}</p>}
          <div className="admin-dialog-footer">
            <button type="button" className="admin-btn admin-btn-secondary" onClick={() => dialogRef.current?.close()}>Cancelar</button>
            <button type="submit" className="admin-btn admin-btn-primary" disabled={pending}>{pending ? 'Guardando…' : 'Guardar datos'}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
