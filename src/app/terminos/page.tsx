import type { Metadata } from 'next';
import { getSettings } from '@/app/admin/configuracion/actions';
import LegalPage from '@/components/LegalPage';
import { getDefaultTerms, parseLegalText } from '@/lib/legal';

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'Términos y condiciones - Tendencia Shop',
    description: 'Condiciones de compra, pagos, envíos, garantía y derecho de arrepentimiento.',
    alternates: { canonical: `${(await getSettings()).publicSiteUrl}/terminos` },
  };
}

export default async function Page() {
  const settings = await getSettings();
  return <LegalPage title="Términos y condiciones" blocks={parseLegalText(settings.legalTermsText || getDefaultTerms(settings))} />;
}
