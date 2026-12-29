import Link from 'next/link';
import Form from 'next/form';
import { asc } from 'drizzle-orm';
import { db } from '@/lib/db';
import { categories } from '@/drizzle/schema';
import AutoSubmitSelect from '@/components/admin/AutoSubmitSelect';
import ProductsTable from '@/components/admin/ProductsTable';
import { countViews, filterProducts, LISTING_SORTS, LISTING_VIEWS, sortProducts } from '@/lib/products/listing';
import { loadListing, loadMainImages } from '@/lib/products/listing-data';
import '../inventario/inventario.css';
import './productos.css';
import { requirePagePermission } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const PER_PAGE = 20;

interface ProductsPageProps {
  searchParams: Promise<{ page?: string; search?: string; category?: string; sort?: string; status?: string }>;
}

export default async function AdminProductsPage({ searchParams }: ProductsPageProps) {
  await requirePagePermission('catalog');
  const params = await searchParams;
  const search = (params.search ?? '').trim();
  const categoryId = Number(params.category) || undefined;
  const view = LISTING_VIEWS.find(({ value }) => value === params.status)?.value ?? 'all';
  const sort = LISTING_SORTS.find(({ value }) => value === params.sort)?.value ?? 'newest';

  const [allProducts, allCategories] = await Promise.all([
    loadListing(),
    db.select({ id: categories.id, name: categories.name }).from(categories).orderBy(asc(categories.name)),
  ]);
  const found = filterProducts(allProducts, { search, categoryId });
  const counts = countViews(found);
  const matching = sortProducts(filterProducts(found, { view }), sort);
  const totalPages = Math.max(1, Math.ceil(matching.length / PER_PAGE));
  const page = Math.min(totalPages, Math.max(1, Math.floor(Number(params.page)) || 1));
  const offset = (page - 1) * PER_PAGE;
  const pageItems = matching.slice(offset, offset + PER_PAGE);
  const images = await loadMainImages(pageItems.map((product) => product.id));
  const isFiltered = Boolean(search || categoryId);

  const buildUrl = (changes: Record<string, string | undefined>) => {
    const next = { search, category: categoryId?.toString(), sort: sort === 'newest' ? undefined : sort, status: view === 'all' ? undefined : view, ...changes };
    const query = new URLSearchParams(Object.entries(next).filter((entry): entry is [string, string] => Boolean(entry[1]))).toString();
    return `/admin/productos${query ? `?${query}` : ''}`;
  };

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Productos</h1>
          <p className="admin-page-subtitle">Precios, stock y variantes tal como los ve tu cliente.</p>
        </div>
        <div className="admin-page-header-actions">
          <Link href="/admin/productos/new" className="admin-btn admin-btn-primary">Agregar producto</Link>
        </div>
      </div>

      {allProducts.length === 0 ? (
        <div className="admin-empty-state">
          <h2 className="admin-empty-state-title">Todavía no tenés productos</h2>
          <p className="admin-empty-state-text">Cargá el primero con su foto, precio y stock.</p>
          <Link href="/admin/productos/new" className="admin-btn admin-btn-primary">Agregar producto</Link>
        </div>
      ) : (
        <>
          <nav className="admin-status-tabs" aria-label="Filtrar productos">
            {LISTING_VIEWS.map((tab) => (
              <Link
                key={tab.value}
                href={buildUrl({ status: tab.value === 'all' ? undefined : tab.value })}
                className={`admin-status-tab ${view === tab.value ? 'admin-status-tab-active' : ''}`}
                aria-current={view === tab.value ? 'true' : undefined}
              >
                <span>{tab.label}</span>
                <span className="admin-status-badge">{counts[tab.value]}</span>
              </Link>
            ))}
          </nav>

          {/* The key resets the fields when the filters change through a link. */}
          <Form action="/admin/productos" className="admin-catalog-filters" key={`${search}|${categoryId}|${sort}|${view}`}>
            {view !== 'all' && <input type="hidden" name="status" value={view} />}
            <input type="search" name="search" defaultValue={search} placeholder="Nombre o SKU" aria-label="Buscar por nombre o SKU" className="admin-input" />
            <button type="submit" className="admin-btn admin-btn-secondary">Buscar</button>
            <AutoSubmitSelect name="category" defaultValue={categoryId ?? ''} className="admin-select" aria-label="Filtrar por categoría">
              <option value="">Todas las categorías</option>
              {allCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </AutoSubmitSelect>
            <AutoSubmitSelect name="sort" defaultValue={sort} className="admin-select" aria-label="Ordenar">
              {LISTING_SORTS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </AutoSubmitSelect>
            {isFiltered && <Link href={buildUrl({ search: undefined, category: undefined })} className="admin-btn admin-btn-ghost">Limpiar</Link>}
          </Form>

          {pageItems.length === 0 ? (
            <div className="admin-empty-state">
              <h2 className="admin-empty-state-title">{search ? `No encontramos productos para “${search}”` : 'No hay productos en esta vista'}</h2>
              <p className="admin-empty-state-text">{isFiltered ? 'Probá con otra palabra o quitá los filtros.' : 'Elegí otra vista para ver el resto del catálogo.'}</p>
            </div>
          ) : (
            <ProductsTable
              products={pageItems.map((product) => ({ ...product, imageUrl: images.get(product.id) ?? null }))}
              categories={allCategories}
            />
          )}

          {matching.length > 0 && (
            <div className="admin-pagination">
              <span className="admin-pagination-info">
                {offset + 1}-{offset + pageItems.length} de {matching.length} {matching.length === 1 ? 'producto' : 'productos'}
              </span>
              {totalPages > 1 && (
                <nav className="admin-pagination-buttons" aria-label="Páginas">
                  {page > 1 && <Link href={buildUrl({ page: String(page - 1) })} className="admin-btn admin-btn-ghost admin-btn-sm admin-pagination-btn" aria-label="Página anterior">←</Link>}
                  {Array.from({ length: Math.min(totalPages, 5) }, (_, index) => Math.max(1, Math.min(page - 2, totalPages - 4)) + index).map((number) => (
                    <Link
                      key={number}
                      href={buildUrl({ page: String(number) })}
                      aria-label={`Página ${number}`}
                      aria-current={number === page ? 'page' : undefined}
                      className={`admin-btn admin-btn-sm admin-pagination-btn ${number === page ? 'admin-btn-primary' : 'admin-btn-ghost'}`}
                    >
                      {number}
                    </Link>
                  ))}
                  {page < totalPages && <Link href={buildUrl({ page: String(page + 1) })} className="admin-btn admin-btn-ghost admin-btn-sm admin-pagination-btn" aria-label="Página siguiente">→</Link>}
                </nav>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
