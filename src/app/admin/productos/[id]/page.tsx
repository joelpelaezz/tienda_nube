import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { categories } from '@/drizzle/schema';
import { requirePagePermission } from '@/lib/auth';
import { loadProductForm, loadVariantTypes } from '@/lib/products/product-form-data';
import ProductForm from '@/components/admin/product-form/ProductForm';

export const dynamic = 'force-dynamic';

export default async function AdminProductEditPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ creado?: string }>;
}) {
  await requirePagePermission('catalog');
  const productId = Number((await params).id);
  if (!Number.isSafeInteger(productId) || productId <= 0) notFound();

  const [product, allCategories, variantTypes] = await Promise.all([
    loadProductForm(productId), db.select().from(categories), loadVariantTypes(),
  ]);
  if (!product) notFound();

  return <ProductForm key={product.id} product={product} categories={allCategories} variantTypes={variantTypes} justCreated={(await searchParams).creado === '1'} />;
}
