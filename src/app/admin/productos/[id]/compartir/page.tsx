import Link from 'next/link';
import { notFound } from 'next/navigation';
import { inArray } from 'drizzle-orm';
import { getSettings } from '@/app/admin/configuracion/actions';
import { categories } from '@/drizzle/schema';
import { requirePagePermission } from '@/lib/auth';
import { db } from '@/lib/db';
import { summarizeStock } from '@/lib/products/listing';
import { loadProductForm } from '@/lib/products/product-form-data';
import { getSocialPrice } from '@/lib/products/social-post';
import { getLinkBase } from '@/lib/site-url';
import { getStorePaymentMethods } from '@/lib/store-payments';
import ShareKit from './ShareKit';
import './compartir.css';

export const dynamic = 'force-dynamic';

export default async function ShareProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePagePermission('catalog');
  const productId = Number((await params).id);
  if (!Number.isSafeInteger(productId) || productId <= 0) notFound();

  const [product, settings] = await Promise.all([loadProductForm(productId), getSettings()]);
  if (!product) notFound();
  const [methods, categoryRows] = await Promise.all([
    getStorePaymentMethods(settings),
    product.categoryIds.length ? db.select({ name: categories.name }).from(categories).where(inArray(categories.id, product.categoryIds)) : [],
  ]);

  const variants = product.variants.filter((variant) => variant.isVisible);
  const transfer = methods.find((method) => method.id === 'transferencia');
  const siteUrl = getLinkBase(settings.publicSiteUrl);
  const photos = [...new Set([...product.images.map(({ url }) => url), ...variants.flatMap(({ imageUrl }) => (imageUrl ? [imageUrl] : []))])];
  const { level } = summarizeStock({
    ...product, sku: null, stock: product.stock ?? 0, reservedStock: product.reservedStock ?? 0, variants: variants.map((variant) => ({ ...variant, sku: null })),
  });
  const warning = !product.isVisible
    ? 'Este producto está oculto: quien vea la publicación no lo va a encontrar en la tienda.'
    : level === 'out' ? 'Este producto no tiene stock: quien vea la publicación no va a poder comprarlo.' : null;

  return (
    <div>
      <Link href={`/admin/productos/${product.id}`} className="admin-edit-back-link">← {product.name}</Link>
      <header className="admin-edit-header">
        <h1 className="admin-page-title">Compartir en redes</h1>
      </header>
      {warning && <p className="share-warning" role="alert">{warning}</p>}
      {photos.length === 0 ? (
        <div className="admin-card">
          <p>Para armar la publicación hace falta al menos una foto. <Link href={`/admin/productos/${product.id}`} className="admin-link">Agregar fotos</Link></p>
        </div>
      ) : (
        <ShareKit
          slug={product.slug}
          photos={photos}
          product={{
            name: product.name,
            description: product.description ?? '',
            categories: categoryRows.map(({ name }) => name),
            price: getSocialPrice({ ...product, variants }, transfer ? transfer.discountPercent ?? 0 : null),
            url: `${siteUrl}/productos/${encodeURIComponent(product.slug)}`,
            site: siteUrl.replace(/^https?:\/\//, ''),
            storeName: settings.storeName,
          }}
        />
      )}
    </div>
  );
}
