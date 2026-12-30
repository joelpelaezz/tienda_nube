import type { Metadata } from 'next';
import { getSettings } from '@/app/admin/configuracion/actions';
import CookiePreferences from '@/components/CookiePreferences';
import LegalPage from '@/components/LegalPage';
import { getDefaultPrivacy, parseLegalText } from '@/lib/legal';

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'Política de privacidad - Tendencia Shop',
    description: 'Qué datos guarda la tienda, para qué los usa y cómo pedir que los cambie o los borre.',
    alternates: { canonical: `${(await getSettings()).publicSiteUrl}/privacidad` },
  };
}

export default async function Page() {
  const settings = await getSettings();
  return (
    <LegalPage title="Política de privacidad" blocks={parseLegalText(settings.legalPrivacyText || getDefaultPrivacy(settings))}>
      <CookiePreferences />
    </LegalPage>
  );
}
