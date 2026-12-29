import '@/app/auth.css';

import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { STORE_LOGO_URL } from '@/lib/brand';

export default function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <Image src={STORE_LOGO_URL} alt="Tendencia Shop" width={240} height={64} className="auth-logo" />
          <h1 className="auth-title">{title}</h1>
          <p className="auth-subtitle">{subtitle}</p>
        </div>
        {children}
        <div className="auth-footer"><Link href="/ingresar">Volver a iniciar sesión</Link></div>
      </div>
    </main>
  );
}
