import Link from 'next/link';

/** Previous / next links for admin lists. Renders nothing when everything fits in one page. */
export default function ListPagination({ page, pages, hrefFor }: { page: number; pages: number; hrefFor: (page: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav className="admin-pagination" aria-label="Páginas">
      <span className="admin-pagination-info">Página {page} de {pages}</span>
      <div className="admin-pagination-buttons">
        {page > 1 && <Link href={hrefFor(page - 1)} className="admin-btn admin-btn-secondary admin-btn-sm">← Anterior</Link>}
        {page < pages && <Link href={hrefFor(page + 1)} className="admin-btn admin-btn-secondary admin-btn-sm">Siguiente →</Link>}
      </div>
    </nav>
  );
}
