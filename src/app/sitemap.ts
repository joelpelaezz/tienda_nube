import { desc, eq } from 'drizzle-orm';
import type { MetadataRoute } from 'next';
import { getSettings } from '@/app/admin/configuracion/actions';
import { products } from '@/drizzle/schema';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

const PAGES = ['', '/productos', '/contacto', '/arrepentimiento', '/terminos', '/privacidad'];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [{ publicSiteUrl }, visible] = await Promise.all([
    getSettings(),
    db.select({ slug: products.slug }).from(products)
      .where(eq(products.isVisible, true)).orderBy(desc(products.id)).limit(40_000),
  ]);
  return [
    ...PAGES.map((path) => ({ url: `${publicSiteUrl}${path}` })),
    ...visible.map(({ slug }) => ({ url: `${publicSiteUrl}/productos/${encodeURIComponent(slug)}` })),
  ];
}
