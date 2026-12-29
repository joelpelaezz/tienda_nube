import type { Metadata } from 'next';
import Link from 'next/link';
import { getSettings } from '@/app/admin/configuracion/actions';
import LegalPage from '@/components/LegalPage';
import WithdrawalForm from './WithdrawalForm';

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'Botón de arrepentimiento - Tendencia Shop',
    description: 'Pedí la cancelación de tu compra dentro de los 10 días, sin dar motivos y sin costo.',
    alternates: { canonical: `${(await getSettings()).publicSiteUrl}/arrepentimiento` },
  };
}

export default function WithdrawalPage() {
  return (
    <LegalPage
      title="Botón de arrepentimiento"
      blocks={[
        { type: 'paragraph', text: '¿Te arrepentiste de tu compra? Tenés 10 días corridos desde que la recibiste, o desde que la hiciste si eso fue después, para pedir la cancelación. No hace falta que des un motivo y la devolución no tiene costo.' },
        { type: 'paragraph', text: 'Completá este formulario y te damos un código para seguir tu solicitud. No necesitás tener una cuenta.' },
      ]}
    >
      <WithdrawalForm />
      <p className="text-sm text-gray-500 mt-6">
        Hay excepciones que fija la ley. Las encontrás en los <Link href="/terminos" className="underline">términos y condiciones</Link>.
      </p>
    </LegalPage>
  );
}
