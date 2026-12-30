import { asc, desc, eq } from 'drizzle-orm';
import type { MetadataRoute } from 'next';
import { getSettings } from '@/app/admin/configuracion/actions';
import { categories, productCategories, products } from '@/drizzle/schema';
import { db } from '@/lib/db';
import { getCategoryPath } from '@/lib/products/catalog-seo';

export const dynamic = 'force-dynamic';

const PAGES = ['', '/productos', '/contacto', '/arrepentimiento', '/terminos', '/privacidad'];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [{ publicSiteUrl }, visible, withProducts] = await Promise.all([
    getSettings(),
    db.select({ slug: products.slug }).from(products)
      .where(eq(products.isVisible, true)).orderBy(desc(products.id)).limit(40_000),
    // Empty categories are left out: they have nothing to show.
    db.selectDistinct({ slug: categories.slug }).from(categories)
      .innerJoin(productCategories, eq(productCategories.categoryId, categories.id))
      .innerJoin(products, eq(products.id, productCategories.productId))
      .where(eq(products.isVisible, true)).orderBy(asc(categories.slug)),
  ]);
  return [
    ...PAGES.map((path) => ({ url: `${publicSiteUrl}${path}` })),
    ...withProducts.map(({ slug }) => ({ url: `${publicSiteUrl}${getCategoryPath(slug)}` })),
    ...visible.map(({ slug }) => ({ url: `${publicSiteUrl}/productos/${encodeURIComponent(slug)}` })),
  ];
}
