'use client';

import { type FormEvent, useEffect, useRef, useState } from 'react';

const FIELDS = [
  { name: 'name', label: 'Nombre y apellido', type: 'text', autoComplete: 'name', maxLength: 120, required: true },
  { name: 'email', label: 'Email', type: 'email', autoComplete: 'email', maxLength: 180, required: true },
  { name: 'orderNumber', label: 'Número de pedido (opcional, empieza con TS-)', type: 'text', autoComplete: 'off', maxLength: 60, required: false },
  { name: 'phone', label: 'Teléfono (opcional)', type: 'tel', autoComplete: 'tel', maxLength: 40, required: false },
] as const;

export default function WithdrawalForm() {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const result = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (code) result.current?.focus();
  }, [code]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSending(true);
    setError('');
    try {
      const response = await fetch('/api/withdrawal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(form.entries())),
      });
      const data = await response.json();
      if (response.ok && data.code) setCode(data.code);
      else setError(data.error || 'No pudimos registrar tu solicitud. Intentá de nuevo.');
    } catch {
      setError('No pudimos registrar tu solicitud. Revisá tu conexión e intentá de nuevo.');
    } finally {
      setSending(false);
    }
  }

  if (code) {
    return (
      <div className="legal-result" role="status" tabIndex={-1} ref={result}>
        <h2 className="font-bold">Recibimos tu solicitud</h2>
        <p className="legal-result-code">{code}</p>
        <p>Guardá este código: identifica tu solicitud. Te vamos a escribir dentro de las 24 horas para coordinar la devolución.</p>
      </div>
    );
  }

  return (
    <form className="contacto-form mt-8" onSubmit={handleSubmit}>
      {FIELDS.map(({ name, label, ...field }) => (
        <div key={name} className="contacto-form-group">
          <label htmlFor={`withdrawal-${name}`} className="contacto-form-label">{label}</label>
          <input id={`withdrawal-${name}`} name={name} className="contacto-form-input" {...field} />
        </div>
      ))}
      <div className="contacto-form-group">
        <label htmlFor="withdrawal-reason" className="contacto-form-label">Comentario (opcional)</label>
        <textarea id="withdrawal-reason" name="reason" rows={4} maxLength={2000} className="contacto-form-textarea" />
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="contacto-honeypot" />
      {error && <p className="contacto-form-error" role="alert">{error}</p>}
      <button type="submit" className="contacto-form-btn" disabled={sending}>{sending ? 'Enviando...' : 'Enviar solicitud'}</button>
    </form>
  );
}
