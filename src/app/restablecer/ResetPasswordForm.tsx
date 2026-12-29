'use client';

import { type FormEvent, useState } from 'react';
import Link from 'next/link';
import { MIN_PASSWORD_LENGTH, getPasswordError, withCallback } from '@/lib/account';

export default function ResetPasswordForm({ isInvitation }: { isInvitation: boolean }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const problem = getPasswordError(password) ?? (password === confirmation ? null : 'Las contraseñas no coinciden.');
    setError(problem ?? '');
    if (problem) return;
    setLoading(true);
    try {
      const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await response.json();
      if (response.ok) {
        window.history.replaceState(null, '', window.location.pathname);
        setDone(true);
      } else {
        setExpired(Boolean(data.expired));
        setError(data.error || 'No pudimos cambiar la contraseña. Intentá de nuevo.');
      }
    } catch {
      setError('No pudimos cambiar la contraseña. Revisá tu conexión e intentá de nuevo.');
    } finally {
      setLoading(false);
    }
  }

  if (done && isInvitation) {
    return <p className="auth-notice" role="status">Tu cuenta está lista. <Link href={withCallback('/ingresar', '/admin')}>Entrá a la administración</Link></p>;
  }
  if (done) {
    return <p className="auth-notice" role="status">Listo, cambiaste tu contraseña. Cerramos tu sesión en todos los dispositivos: ingresá con la nueva.</p>;
  }

  return (
    <form onSubmit={handleSubmit} className="auth-form">
      {error && <div className="auth-error" role="alert">{error} {expired && <Link href="/recuperar">Pedir otro enlace</Link>}</div>}
      <div className="auth-field">
        <label className="auth-label" htmlFor="password">Contraseña nueva</label>
        <input id="password" type="password" className="auth-input" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={`Mínimo ${MIN_PASSWORD_LENGTH} caracteres`} required autoComplete="new-password" />
      </div>
      <div className="auth-field">
        <label className="auth-label" htmlFor="confirmation">Repetir contraseña</label>
        <input id="confirmation" type="password" className="auth-input" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required autoComplete="new-password" />
      </div>
      <button type="submit" className="auth-submit" disabled={loading}>{loading ? 'Guardando...' : 'Guardar contraseña'}</button>
    </form>
  );
}
