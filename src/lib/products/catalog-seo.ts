export type CatalogParams = Partial<Record<'q' | 'categoria' | 'color' | 'disfraz' | 'tamano' | 'precio_desde' | 'precio_hasta' | 'orden' | 'page', string>>;

export const getCategoryPath = (slug: string): string => `/productos?categoria=${encodeURIComponent(slug)}`;

/** How a list of products is presented to search engines: only the catalog, the categories and their next pages count. */
export function getCatalogSeo(
  params: CatalogParams,
  { storeName, category, hasProducts }: { storeName: string; category: { name: string; slug: string } | null; hasProducts: boolean },
): { title: string; description: string; heading: string; path: string; index: boolean } {
  const { q, categoria, page, ...filters } = params;
  const isFiltered = Object.values(filters).some(Boolean);
  const pageNumber = Number.parseInt(page || '1', 10) || 1;
  const heading = category?.name ?? 'Productos';
  const base = category ? getCategoryPath(category.slug) : '/productos';
  const showsPage = pageNumber > 1 && !isFiltered && !q;
  return {
    title: `${heading}${showsPage ? ` (página ${pageNumber})` : ''} - ${storeName}`,
    description: category
      ? `Comprá ${category.name} en ${storeName}. Mirá los modelos, precios y stock, y comprá online.`
      : `Todos los productos de ${storeName}: mirá los modelos, precios y stock, y comprá online.`,
    heading,
    path: showsPage ? `${base}${category ? '&' : '?'}page=${pageNumber}` : base,
    // An empty read of the whole catalog may be a passing failure: it must not hide the store.
    index: !q && (!categoria || (category !== null && hasProducts)),
  };
}
