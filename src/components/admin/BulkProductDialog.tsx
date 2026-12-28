'use client';

import { useEffect, useRef, useState } from 'react';
import type { BulkProductAction } from '@/app/admin/productos/actions';
import { adjustProductPrices, summarizePrice, type ListingProduct, type PriceAdjustment } from '@/lib/products/listing';
import { formatPrice } from '@/lib/utils/format';

export type BulkDialogKind = 'price' | 'category' | 'badge' | 'delete';

const TITLES: Record<BulkDialogKind, string> = {
  price: 'Ajustar precios',
  category: 'Cambiar categorías',
  badge: 'Cambiar etiqueta',
  delete: 'Eliminar productos',
};

export function formatRange({ min, max }: { min: number | null; max: number | null }) {
  if (min == null) return 'Sin precio';
  return min === max ? formatPrice(min) : `${formatPrice(min)} – ${formatPrice(max)}`;
}

interface BulkProductDialogProps {
  kind: BulkDialogKind;
  products: ListingProduct[];
  categories: Array<{ id: number; name: string }>;
  isPending: boolean;
  error: string;
  onApply: (action: BulkProductAction) => void;
  onClose: () => void;
}

export default function BulkProductDialog({ kind, products, categories, isPending, error, onApply, onClose }: BulkProductDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [adjustment, setAdjustment] = useState<PriceAdjustment>({ target: 'all', mode: 'percent', direction: 'increase', value: 0, rounding: 100 });
  const [categoryMode, setCategoryMode] = useState<'add' | 'replace' | 'remove'>('add');
  const [categoryId, setCategoryId] = useState('');
  const [badge, setBadge] = useState('');

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const setPrice = (changes: Partial<PriceAdjustment>) => setAdjustment((current) => ({ ...current, ...changes }));
  const hasValue = Number.isFinite(adjustment.value) && adjustment.value > 0;
  const preview = kind === 'price' && hasValue ? products.map((product) => ({ product, result: adjustProductPrices(product, adjustment) })) : [];
  const problem = preview.find(({ result }) => !result.ok);
  const changes = preview.filter(({ result }) => result.ok && result.changed).length;

  const canApply = {
    price: changes > 0 && !problem,
    category: categoryId !== '',
    badge: true,
    delete: true,
  }[kind];

  const apply = () => {
    if (kind === 'price') onApply({ type: 'price', adjustment });
    if (kind === 'category') onApply({ type: 'category', mode: categoryMode, categoryId: Number(categoryId) });
    if (kind === 'badge') onApply({ type: 'badge', badge: badge.trim() || null });
    if (kind === 'delete') onApply({ type: 'delete' });
  };

  const count = `${products.length} ${products.length === 1 ? 'producto' : 'productos'}`;

  return (
    <dialog ref={dialogRef} className="admin-bulk-dialog" aria-labelledby="bulk-dialog-title" onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); if (canApply && !isPending) apply(); }}>
        <header className="admin-inventory-modal-header">
          <div>
            <h2 id="bulk-dialog-title">{TITLES[kind]}</h2>
            <p>{count}</p>
          </div>
          <button type="button" className="admin-inventory-modal-close" onClick={() => dialogRef.current?.close()} aria-label="Cerrar">×</button>
        </header>

        <div className="admin-inventory-modal-body admin-bulk-dialog-body">
          {kind === 'price' && (
            <>
              <div className="admin-bulk-dialog-grid">
                <label className="admin-form-label">
                  Cambio
                  <select className="admin-select" value={adjustment.direction} onChange={(event) => setPrice({ direction: event.target.value as PriceAdjustment['direction'] })}>
                    <option value="increase">Aumentar</option>
                    <option value="decrease">Bajar</option>
                  </select>
                </label>
                <label className="admin-form-label">
                  Cuánto
                  <span className="admin-bulk-dialog-amount">
                    <input className="admin-input" type="number" min="0" step="any" inputMode="decimal" autoFocus value={adjustment.value || ''} onChange={(event) => setPrice({ value: Number(event.target.value) })} />
                    <select className="admin-select" aria-label="Unidad" value={adjustment.mode} onChange={(event) => setPrice({ mode: event.target.value as PriceAdjustment['mode'] })}>
                      <option value="percent">%</option>
                      <option value="fixed">$</option>
                    </select>
                  </span>
                </label>
                <label className="admin-form-label">
                  Precios
                  <select className="admin-select" value={adjustment.target} onChange={(event) => setPrice({ target: event.target.value as PriceAdjustment['target'] })}>
                    <option value="all">Todos los precios</option>
                    <option value="regular">Solo el precio</option>
                    <option value="offer">Solo la oferta</option>
                  </select>
                </label>
                <label className="admin-form-label">
                  Redondear
                  <select className="admin-select" value={adjustment.rounding} onChange={(event) => setPrice({ rounding: Number(event.target.value) })}>
                    <option value={1}>Sin redondear</option>
                    <option value={100}>A $1</option>
                    <option value={1000}>A $10</option>
                    <option value={10000}>A $100</option>
                  </select>
                </label>
              </div>
              {preview.length > 0 && (
                <ul className="admin-bulk-preview" aria-label="Así van a quedar">
                  {preview.map(({ product, result }) => (
                    <li key={product.id}>
                      <span>{product.name}</span>
                      {!result.ok
                        ? <span className="admin-field-error">{result.error}</span>
                        : result.changed
                          ? <span>{formatRange(summarizePrice(product))} → <strong>{formatRange(summarizePrice(result.product))}</strong></span>
                          : <span className="admin-field-help">Sin cambios</span>}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {kind === 'category' && (
            <>
              <label className="admin-form-label">
                Qué hacer
                <select className="admin-select" value={categoryMode} onChange={(event) => setCategoryMode(event.target.value as typeof categoryMode)}>
                  <option value="add">Agregar una categoría</option>
                  <option value="replace">Dejar solo esta categoría</option>
                  <option value="remove">Quitar una categoría</option>
                </select>
              </label>
              <label className="admin-form-label">
                Categoría
                <select className="admin-select" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                  <option value="">Elegí una categoría</option>
                  {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </label>
            </>
          )}

          {kind === 'badge' && (
            <label className="admin-form-label">
              Etiqueta
              <input className="admin-input" value={badge} maxLength={40} autoFocus onChange={(event) => setBadge(event.target.value)} placeholder="Nuevo, Últimas unidades…" />
              <span className="admin-field-help">Se ve sobre la foto. Dejala vacía para quitarla.</span>
            </label>
          )}

          {kind === 'delete' && (
            <>
              <p>Se borran para siempre, con sus fotos, variantes e historial de stock. Los que tengan pedidos se conservan.</p>
              <ul className="admin-bulk-preview">{products.map((product) => <li key={product.id}>{product.name}</li>)}</ul>
            </>
          )}
          {error && <p className="admin-field-error" role="alert">{error}</p>}
        </div>

        <footer className="admin-inventory-modal-footer">
          <button type="button" className="admin-btn admin-btn-secondary" onClick={() => dialogRef.current?.close()}>Cancelar</button>
          <button type="submit" className={`admin-btn ${kind === 'delete' ? 'admin-btn-danger' : 'admin-btn-primary'}`} disabled={!canApply || isPending}>
            {isPending ? 'Aplicando…' : kind === 'delete' ? `Eliminar ${count}` : kind === 'price' && changes > 0 ? `Cambiar ${changes} ${changes === 1 ? 'producto' : 'productos'}` : 'Aplicar'}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
