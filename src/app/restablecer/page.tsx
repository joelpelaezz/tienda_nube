import type { Metadata } from 'next';
import AuthCard from '@/components/AuthCard';
import ResetPasswordForm from './ResetPasswordForm';

export const metadata: Metadata = { title: 'Contraseña nueva - Tendencia Shop', robots: { index: false } };

export default function ResetPasswordPage() {
  return (
    <AuthCard title="Contraseña nueva" subtitle="Elegí la contraseña que vas a usar desde ahora">
      <ResetPasswordForm />
    </AuthCard>
  );
}
