import { db } from '@/lib/db';
import { categories, products, productCategories } from '@/drizzle/schema';
import { eq, asc, sql, and } from 'drizzle-orm';
import { CategoryActions } from './CategoryActions';
import CategoriesTree from './CategoriesTree';
import { requirePagePermission } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AdminCategoriesPage() {
  await requirePagePermission('catalog');
  const [cats, counts] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.position), asc(categories.id)),
    db.select({ categoryId: categories.id, count: sql<number>`count(${products.id})::int` })
      .from(categories)
      .leftJoin(productCategories, eq(productCategories.categoryId, categories.id))
      .leftJoin(products, and(eq(products.id, productCategories.productId), eq(products.isVisible, true)))
      .groupBy(categories.id),
  ]);

  const countMap = Object.fromEntries(counts.map((category) => [category.categoryId, category.count]));

  return (
    <div>
      <div className="admin-cat-header">
        <div className="admin-cat-header-text">
          <h1>Categorías</h1>
          <p>Arrastrá una categoría sobre otra para convertirla en hija. Soltala en el nivel raíz para volverla principal.</p>
        </div>
        <div className="admin-cat-actions"><CategoryActions mode="create" categories={cats} /></div>
      </div>

       <div className="admin-table-container admin-categories-responsive">
        {cats.length === 0 ? (
          <div className="admin-empty-state">
            <div className="admin-empty-state-title">No hay categorías</div>
            <div className="admin-empty-state-text">Creá una categoría para organizar tus productos.</div>
            <div style={{ marginTop: 'var(--nimbus-space-4)' }}><CategoryActions mode="create" categories={cats} /></div>
          </div>
        ) : (
          <CategoriesTree categories={cats} countMap={countMap} />
        )}
      </div>
    </div>
  );
}
