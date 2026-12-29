'use client';

import { Fragment, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useCan } from '@/components/admin/role-context';
import Link from 'next/link';
import Image from 'next/image';
import EditStockModal from '@/app/admin/inventario/EditStockModal';
import { bulkUpdateProducts, type BulkProductAction } from '@/app/admin/productos/actions';
import { getAvailable, getListingPrice, getStockLevel, summarizePrice, summarizeStock, type ListingProduct, type ListingVariant } from '@/lib/products/listing';
import { isSellablePrice } from '@/lib/products/pricing';
import { formatPrice } from '@/lib/utils/format';
import BulkProductDialog, { formatRange, type BulkDialogKind } from './BulkProductDialog';

type Product = ListingProduct & { slug: string; badge: string | null; imageUrl: string | null };

const BULK_ACTIONS: Array<{ kind: BulkDialogKind; label: string }> = [
  { kind: 'price', label: 'Precios' },
  { kind: 'category', label: 'Categorías' },
  { kind: 'badge', label: 'Etiqueta' },
];

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export default function ProductsTable({ products, categories }: { products: Product[]; categories: Array<{ id: number; name: string }> }) {
  const router = useRouter();
  const canDelete = useCan('catalog.delete');
  const [isPending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [dialog, setDialog] = useState<BulkDialogKind | null>(null);
  const [editing, setEditing] = useState<{ product: Product; variant?: ListingVariant } | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Only what is on screen can be changed: filters and pages must not leave hidden selections.
  const selectedProducts = products.filter((product) => selected.has(product.id));
  const allSelected = selectedProducts.length === products.length;
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));

  const toggle = (setter: typeof setSelected, id: number) => setter((current) => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  const run = (ids: number[], action: BulkProductAction, done: string) => {
    setMessage('');
    setError('');
    startTransition(async () => {
      try {
        const result = await bulkUpdateProducts(ids, action);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setMessage(action.type === 'delete'
          ? [
              result.deletedIds.length > 0 && `${plural(result.deletedIds.length, 'producto eliminado', 'productos eliminados')}.`,
              result.blockedIds.length > 0 && `${plural(result.blockedIds.length, 'se conservó porque tiene', 'se conservaron porque tienen')} pedidos: podés ocultarlos.`,
            ].filter(Boolean).join(' ')
          : done);
        setDialog(null);
        if (action.type === 'delete') setSelected(new Set());
        router.refresh();
      } catch {
        setError('No pudimos aplicar el cambio. Revisá tu conexión y probá de nuevo.');
      }
    });
  };

  const runOnSelection = (action: BulkProductAction) => {
    const count = plural(selectedProducts.length, 'producto actualizado', 'productos actualizados');
    run(selectedProducts.map((product) => product.id), action, `${count}.`);
  };

  const stockButton = (product: Product, variant?: ListingVariant) => {
    const item = variant ?? product;
    const available = getAvailable(item);
    return (
      <button
        type="button"
        className={`admin-catalog-stock admin-catalog-stock--${getStockLevel(available)}`}
        onClick={() => setEditing({ product, variant })}
        aria-label={`Editar stock de ${product.name}${variant ? `, ${variant.name}` : ''}: ${available} disponibles`}
        title="Editar stock"
      >
        <strong>{available}</strong>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
      </button>
    );
  };

  return (
    <div>
      <div className="admin-catalog-status" role="status">{message}</div>
      {error && !dialog && <div className="admin-error-box" role="alert">{error}</div>}

      {selectedProducts.length > 0 && (
        <div className="admin-catalog-bulk" role="region" aria-label="Acciones para los productos seleccionados">
          <strong>{plural(selectedProducts.length, 'seleccionado', 'seleccionados')}</strong>
          <div>
            {BULK_ACTIONS.map(({ kind, label }) => (
              <button key={kind} type="button" className="admin-btn admin-btn-secondary admin-btn-sm" onClick={() => { setError(''); setDialog(kind); }}>{label}</button>
            ))}
            <button type="button" className="admin-btn admin-btn-secondary admin-btn-sm" disabled={isPending} onClick={() => runOnSelection({ type: 'visibility', isVisible: true })}>Mostrar</button>
            <button type="button" className="admin-btn admin-btn-secondary admin-btn-sm" disabled={isPending} onClick={() => runOnSelection({ type: 'visibility', isVisible: false })}>Ocultar</button>
            {canDelete && <button type="button" className="admin-btn admin-btn-secondary admin-btn-sm admin-btn-danger-text" onClick={() => { setError(''); setDialog('delete'); }}>Eliminar</button>}
            <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => setSelected(new Set())}>Cancelar</button>
          </div>
        </div>
      )}

      <label className="admin-catalog-select-all">
        <input type="checkbox" className="admin-checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(products.map((product) => product.id)))} />
        Seleccionar todos
      </label>

      <div className="admin-card admin-catalog">
        <table className="admin-table" aria-busy={isPending}>
          <thead>
            <tr>
              <th className="admin-catalog-check">
                <input type="checkbox" className="admin-checkbox" aria-label="Seleccionar todos los productos de esta página" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(products.map((product) => product.id)))} />
              </th>
              <th>Producto</th>
              <th>Disponible</th>
              <th>Precio</th>
              <th>En la tienda</th>
              <th><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => {
              const stock = summarizeStock(product);
              const price = summarizePrice(product);
              const variantCount = product.variants.length;
              const isOpen = open.has(product.id);
              const details = [product.categoryIds.map((id) => categoryNames.get(id)).filter(Boolean).join(', '), product.sku && `SKU ${product.sku}`].filter(Boolean).join(' · ');

              return (
                <Fragment key={product.id}>
                  <tr className={selected.has(product.id) ? 'admin-catalog-row--selected' : undefined}>
                    <td className="admin-catalog-check">
                      <input type="checkbox" className="admin-checkbox" aria-label={`Seleccionar ${product.name}`} checked={selected.has(product.id)} onChange={() => toggle(setSelected, product.id)} />
                    </td>
                    <td className="admin-catalog-product">
                      <div className="admin-table-product-cell">
                        {product.imageUrl
                          ? <Image src={product.imageUrl} alt="" width={56} height={56} className="admin-table-product-img" />
                          : <span className="admin-table-product-img admin-catalog-no-photo">Sin foto</span>}
                        <div>
                          <Link href={`/admin/productos/${product.id}`} className="admin-productos-product-link">{product.name}</Link>
                          {details && <div className="admin-catalog-muted">{details}</div>}
                          {variantCount > 0 && (
                            <button type="button" className="admin-catalog-expand" aria-expanded={isOpen} onClick={() => toggle(setOpen, product.id)}>
                              {plural(variantCount, 'variante', 'variantes')}
                              <span aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </td>
                    <td data-label="Disponible">
                      {stock.level === 'untracked'
                        ? <span className="admin-catalog-muted">Digital</span>
                        : variantCount > 0
                          ? <span className={`admin-catalog-stock admin-catalog-stock--${stock.level === 'low' ? 'ok' : stock.level}`}><strong>{stock.available}</strong></span>
                          : stockButton(product)}
                      {stock.level !== 'untracked' && (
                        <div className="admin-catalog-notes">
                          {variantCount > 0 && stock.out > 0 && <span className="admin-catalog-danger">{stock.out === variantCount ? 'Sin stock' : `${stock.out} de ${variantCount} sin stock`}</span>}
                          {variantCount === 0 && stock.level === 'out' && <span className="admin-catalog-danger">Sin stock</span>}
                          {stock.reserved > 0 && <span>{plural(stock.reserved, 'reservado', 'reservados')}</span>}
                        </div>
                      )}
                    </td>
                    <td data-label="Precio">
                      <span className={price.min == null ? 'admin-catalog-warning' : 'admin-catalog-price'}>{price.min == null ? 'A consultar' : formatRange(price)}</span>
                      <div className="admin-catalog-notes">
                        {price.onSale && <span>{price.regular != null && price.min === price.max ? <>Antes <s>{formatPrice(price.regular)}</s></> : 'Con ofertas'}</span>}
                        {variantCount === 0 && price.min != null && product.priceTransfer != null && <span>Transferencia {formatPrice(product.priceTransfer)}</span>}
                        {variantCount > 0 && price.min != null && price.missing > 0 && <span className="admin-catalog-warning">{price.missing} sin precio</span>}
                      </div>
                    </td>
                    <td data-label="En la tienda">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={product.isVisible}
                        aria-label={`Mostrar ${product.name} en la tienda`}
                        className="admin-catalog-switch"
                        disabled={isPending}
                        onClick={() => run([product.id], { type: 'visibility', isVisible: !product.isVisible }, `${product.name} ${product.isVisible ? 'ya no se ve' : 'ahora se ve'} en la tienda.`)}
                      >
                        <span aria-hidden="true" />{product.isVisible ? 'Visible' : 'Oculto'}
                      </button>
                    </td>
                    <td className="admin-catalog-actions">
                      <Link href={`/admin/productos/${product.id}`} className="admin-btn admin-btn-secondary admin-btn-sm" aria-label={`Editar ${product.name}`}>Editar</Link>
                      {product.isVisible && <a href={`/productos/${product.slug}`} target="_blank" rel="noopener noreferrer" className="admin-btn admin-btn-ghost admin-btn-sm" aria-label={`Ver ${product.name} en la tienda (se abre en otra pestaña)`}>Ver ↗</a>}
                    </td>
                  </tr>
                  {isOpen && product.variants.map((variant) => {
                    const variantPrice = getListingPrice(product, variant);
                    return (
                      <tr key={variant.id} className="admin-catalog-variant">
                        <td />
                        <td className="admin-catalog-variant-name">{variant.name}{variant.sku && <span className="admin-catalog-muted"> · SKU {variant.sku}</span>}</td>
                        <td>
                          {product.productType === 'digital' ? <span className="admin-catalog-muted">Digital</span> : stockButton(product, variant)}
                          {variant.reservedStock > 0 && <div className="admin-catalog-notes">{plural(variant.reservedStock, 'reservado', 'reservados')}</div>}
                        </td>
                        <td>
                          {isSellablePrice(variantPrice.finalPrice) ? <span className="admin-catalog-price">{formatPrice(variantPrice.finalPrice)}</span> : <span className="admin-catalog-warning">A consultar</span>}
                          {variantPrice.isOnSale && <div className="admin-catalog-notes"><span>Antes <s>{formatPrice(variantPrice.regularPrice)}</s></span></div>}
                        </td>
                        <td colSpan={2} />
                      </tr>
                    );
                  })}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {dialog && (
        <BulkProductDialog
          kind={dialog}
          products={selectedProducts}
          categories={categories}
          isPending={isPending}
          error={error}
          onApply={runOnSelection}
          onClose={() => { setDialog(null); setError(''); }}
        />
      )}
      {editing && (
        <EditStockModal
          variantId={editing.variant?.id}
          productId={editing.product.id}
          currentStock={(editing.variant ?? editing.product).stock}
          reservedStock={(editing.variant ?? editing.product).reservedStock}
          productName={editing.product.name}
          variantName={editing.variant?.name}
          onClose={() => setEditing(null)}
          onSaved={(_id, stock) => setMessage(`Stock de ${editing.product.name}${editing.variant ? ` (${editing.variant.name})` : ''}: ${stock}.`)}
        />
      )}
    </div>
  );
}
