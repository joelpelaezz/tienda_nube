import type { MetadataRoute } from 'next';
import { getSettings } from '@/app/admin/configuracion/actions';

export const dynamic = 'force-dynamic';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const { publicSiteUrl } = await getSettings();
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/checkout', '/mis-pedidos', '/ingresar', '/recuperar', '/restablecer', '/registro'] },
    sitemap: `${publicSiteUrl}/sitemap.xml`,
  };
}
