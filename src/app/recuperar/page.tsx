import type { Metadata } from 'next';
import Link from 'next/link';
import AuthCard from '@/components/AuthCard';
import { isEmailConfigured } from '@/lib/email';
import ForgotPasswordForm from './ForgotPasswordForm';

export const metadata: Metadata = { title: 'Recuperar contraseña - Tendencia Shop', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default function ForgotPasswordPage() {
  return isEmailConfigured() ? (
    <AuthCard title="Recuperar contraseña" subtitle="Te enviamos un enlace para elegir una nueva">
      <ForgotPasswordForm />
    </AuthCard>
  ) : (
    <AuthCard title="Recuperar contraseña" subtitle="Todavía no podemos enviarte el enlace por email">
      <p className="auth-notice"><Link href="/contacto">Escribinos</Link> desde el email de tu cuenta y te ayudamos.</p>
    </AuthCard>
  );
}
