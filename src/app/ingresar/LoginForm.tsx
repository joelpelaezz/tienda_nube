'use client';

import { useState } from 'react';
import Image from 'next/image';
import { signIn } from 'next-auth/react';
import { withCallback } from '@/lib/account';
import { STORE_LOGO_URL } from '@/lib/brand';
import { signInWithRetry } from '@/lib/sign-in';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import '@/app/auth.css';

export default function LoginForm({ callbackUrl }: { callbackUrl: string }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await signInWithRetry(signIn, { email, password });

      if (!result.ok) {
        setError(result.message);
      } else {
        router.push(callbackUrl);
        router.refresh();
      }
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
          <h1 className="auth-title">Iniciar sesión</h1>
          <p className="auth-subtitle">Ingresá tus datos para continuar</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {error && <div className="auth-error" role="alert">{error}</div>}

          <div className="auth-field">
            <label className="auth-label" htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              className="auth-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@email.com"
              required
              autoComplete="email"
            />
          </div>

          <div className="auth-field">
            <label className="auth-label" htmlFor="password">Contraseña</label>
            <input
              id="password"
              type="password"
              className="auth-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Tu contraseña"
              required
              autoComplete="current-password"
            />
          </div>

          <Link href="/recuperar" className="auth-forgot">¿Olvidaste tu contraseña?</Link>

          <button type="submit" className="auth-submit" disabled={loading}>
            {loading ? 'Ingresando...' : 'Iniciar sesión'}
          </button>
        </form>

        <div className="auth-footer">
          ¿No tenés cuenta? <Link href={withCallback('/registro', callbackUrl)}>Crear cuenta</Link>
        </div>
      </div>
    </main>
  );
}
