'use client';

import { useState } from 'react';
import Image from 'next/image';
import { signIn } from 'next-auth/react';
import { MIN_PASSWORD_LENGTH, withCallback } from '@/lib/account';
import { STORE_LOGO_URL } from '@/lib/brand';
import { signInWithRetry } from '@/lib/sign-in';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import '@/app/auth.css';

export default function RegisterForm({ callbackUrl }: { callbackUrl: string }) {
  const router = useRouter();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    website: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (formData.password !== formData.confirmPassword) {
      setError('Las contraseñas no coinciden');
      return;
    }

    if (formData.password.length < MIN_PASSWORD_LENGTH) {
      setError(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`);
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          email: formData.email,
          password: formData.password,
          website: formData.website,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Error al crear la cuenta');
        return;
      }

      // Auto sign in after registration → session saved in JWT cookie
      const result = await signInWithRetry(signIn, {
        email: formData.email,
        password: formData.password,
      });

      if (!result.ok) {
        router.push(withCallback('/ingresar', callbackUrl));
      } else {
        router.push(callbackUrl);
        router.refresh();
      }
    } catch {
      setError('Ocurrió un error. Intentá de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <div className="auth-card">
        {/* Logo */}
        <div className="auth-header">
          <Image
            src={STORE_LOGO_URL}
            alt="Tendencia Shop"
            width={240}
            height={64}
            className="auth-logo"
          />
          <h1 className="auth-title">Crear cuenta</h1>
          <p className="auth-subtitle">Completá tus datos para registrarte</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {error && <div className="auth-error" role="alert">{error}</div>}

          <div className="auth-field">
            <label className="auth-label" htmlFor="name">Nombre completo</label>
            <input
              id="name"
              name="name"
              type="text"
              className="auth-input"
              value={formData.name}
              onChange={handleChange}
              placeholder="Juan Pérez"
              required
              autoComplete="name"
            />
          </div>

          <div className="auth-field">
            <label className="auth-label" htmlFor="email">Email</label>
            <input
              id="email"
              name="email"
              type="email"
              className="auth-input"
              value={formData.email}
              onChange={handleChange}
              placeholder="tu@email.com"
              required
              autoComplete="email"
            />
          </div>

          <div className="auth-field">
            <label className="auth-label" htmlFor="password">Contraseña</label>
            <input
              id="password"
              name="password"
              type="password"
              className="auth-input"
              value={formData.password}
              onChange={handleChange}
              placeholder={`Mínimo ${MIN_PASSWORD_LENGTH} caracteres`}
              required
              autoComplete="new-password"
            />
          </div>

          <div className="auth-field">
            <label className="auth-label" htmlFor="confirmPassword">Confirmar contraseña</label>
            <input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              className="auth-input"
              value={formData.confirmPassword}
              onChange={handleChange}
              placeholder="Repetí tu contraseña"
              required
              autoComplete="new-password"
            />
          </div>

          {/* Hidden from people; only bots fill it. */}
          <input name="website" value={formData.website} onChange={handleChange} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />

          <div className="auth-check-row">
            <input type="checkbox" id="terms" className="auth-checkbox" required />
            <label htmlFor="terms">
              Acepto los <a href="/terminos" target="_blank">términos y condiciones</a> y la <a href="/privacidad" target="_blank">política de privacidad</a>
            </label>
          </div>

          <button type="submit" className="auth-submit" disabled={loading}>
            {loading ? 'Creando cuenta...' : 'Crear cuenta'}
          </button>
        </form>

        <div className="auth-footer">
          ¿Ya tenés cuenta? <Link href={withCallback('/ingresar', callbackUrl)}>Iniciar sesión</Link>
        </div>
      </div>
    </main>
  );
}
