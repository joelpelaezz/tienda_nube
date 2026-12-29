import type { Metadata } from 'next';
import AuthCard from '@/components/AuthCard';
import ResetPasswordForm from './ResetPasswordForm';

export const metadata: Metadata = { title: 'Contraseña nueva - Tendencia Shop', robots: { index: false } };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ invitacion?: string }> }) {
  const isInvitation = (await searchParams).invitacion === '1';
  return (
    <AuthCard title={isInvitation ? 'Activá tu cuenta' : 'Contraseña nueva'} subtitle={isInvitation ? 'Elegí la contraseña para entrar a la administración' : 'Elegí la contraseña que vas a usar desde ahora'}>
      <ResetPasswordForm isInvitation={isInvitation} />
    </AuthCard>
  );
}
