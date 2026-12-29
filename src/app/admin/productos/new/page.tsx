import { db } from '@/lib/db';
import { categories } from '@/drizzle/schema';
import { requirePagePermission } from '@/lib/auth';
import { loadVariantTypes } from '@/lib/products/product-form-data';
import ProductForm from '@/components/admin/product-form/ProductForm';

export const dynamic = 'force-dynamic';

export default async function NewProductPage() {
  await requirePagePermission('catalog');
  const [allCategories, variantTypes] = await Promise.all([db.select().from(categories), loadVariantTypes()]);
  return <ProductForm product={null} categories={allCategories} variantTypes={variantTypes} />;
}
