'use client';

import { type FormEvent, useState } from 'react';

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();
      if (response.ok) setSentTo(email.trim());
      else setError(data.error || 'No pudimos enviar el enlace. Intentá de nuevo.');
    } catch {
      setError('No pudimos enviar el enlace. Revisá tu conexión e intentá de nuevo.');
    } finally {
      setLoading(false);
    }
  }

  if (sentTo) {
    return (
      <div className="auth-notice" role="status">
        <p>Si hay una cuenta con <strong>{sentTo}</strong>, en unos minutos te llega un email con el enlace. Vence en 1 hora.</p>
        <p>¿No llegó? Revisá la carpeta de spam y que el email sea el de tu cuenta.</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="auth-form">
      {error && <div className="auth-error" role="alert">{error}</div>}
      <div className="auth-field">
        <label className="auth-label" htmlFor="email">Email</label>
        <input id="email" type="email" className="auth-input" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="tu@email.com" required autoComplete="email" />
      </div>
      <button type="submit" className="auth-submit" disabled={loading}>{loading ? 'Enviando...' : 'Enviar enlace'}</button>
    </form>
  );
}
