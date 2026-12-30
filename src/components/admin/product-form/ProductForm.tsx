'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCan } from '@/components/admin/role-context';
import DeleteProductButton from '@/app/admin/productos/DeleteProductButton';
import { saveProduct } from '@/app/admin/productos/actions';
import type { Category } from '@/lib/categories';
import { getDiscountPercent, pesosToCents } from '@/lib/products/pricing';
import {
  type FormErrors, type ProductFormState, type ProductSource, type VariantTypeOption,
  createFormState, getVariantRows, toProductInput, validateProductInput,
} from '@/lib/products/product-form';
import { slugify } from '@/lib/slug';
import CategoryField from './CategoryField';
import { Dialog, NumberField, TextField } from './fields';
import ImageField, { type Upload } from './ImageField';
import VariantField from './VariantField';
import './product-form.css';

const BADGES = ['Nuevo', 'Últimas unidades', 'Edición limitada'];

export default function ProductForm({ product, categories, variantTypes, justCreated = false }: {
  product: ProductSource | null;
  categories: Category[];
  variantTypes: VariantTypeOption[];
  justCreated?: boolean;
}) {
  const router = useRouter();
  const canDelete = useCan('catalog.delete');
  const formRef = useRef<HTMLFormElement>(null);
  const [saved, setSaved] = useState(product);
  const [types, setTypes] = useState(variantTypes);
  const [state, setState] = useState(() => createFormState(product, variantTypes));
  const [baseline, setBaseline] = useState(state);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [errors, setErrors] = useState<FormErrors>({});
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(justCreated ? 'Producto creado.' : '');
  const [moreOpen, setMoreOpen] = useState(false);
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const allowLeave = useRef(false);

  const isNew = saved === null;
  const isDirty = uploads.length > 0 || JSON.stringify(state) !== JSON.stringify(baseline);
  const isUploading = uploads.some((upload) => !upload.error);
  const isPhysical = state.productType !== 'digital';
  const rows = getVariantRows(state, types);
  const hasVariants = rows.length > 0;
  const priceCents = pesosToCents(state.price);
  const discount = getDiscountPercent(priceCents, pesosToCents(state.priceOffer));

  const update = (patch: Partial<ProductFormState>) => {
    setState((current) => ({ ...current, ...patch }));
    setMessage('');
    // Variant errors are numbered by row, so any change to the rows makes them stale.
    const touchesVariants = ['selection', 'rows', 'excluded', 'extras'].some((key) => key in patch);
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => (
      key !== 'form' && !(key in patch) && !(touchesVariants && key.startsWith('variants'))
    ))));
  };
  const text = (field: 'name' | 'description' | 'price' | 'priceOffer' | 'priceTransfer' | 'stock' | 'weight' | 'length' | 'width' | 'height'
    | 'sku' | 'barcode' | 'badge' | 'slug' | 'seoTitle' | 'seoDescription') => ({
    value: state[field], error: errors[field], onChange: (value: string) => update({ [field]: value }),
  });

  // Links of the admin menu and closing the tab must not lose the work silently.
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => { if (!allowLeave.current) event.preventDefault(); };
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
      if (!link || link.target === '_blank' || link.origin !== window.location.origin || event.ctrlKey || event.metaKey || allowLeave.current) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaveTo(link.pathname + link.search);
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [isDirty]);

  // The browser back button does not trigger a click: keep one extra history entry to catch it.
  useEffect(() => {
    if (!isDirty) return;
    window.history.pushState(window.history.state, '', window.location.href);
    const onBack = () => {
      if (allowLeave.current) return;
      window.history.pushState(window.history.state, '', window.location.href);
      setLeaveTo('/admin/productos');
    };
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, [isDirty]);

  useEffect(() => {
    if (failedAttempts === 0) return;
    const target = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid]') ?? document.getElementById('pf-errors');
    target?.focus();
    target?.scrollIntoView({ block: 'center' });
  }, [failedAttempts]);

  const showErrors = (next: FormErrors) => {
    setErrors(next);
    if (next.slug) setMoreOpen(true);
    setFailedAttempts((count) => count + 1);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || isUploading) return;
    const input = toProductInput(state, types);
    const problems = validateProductInput(input);
    if (uploads.length > 0) problems.images = 'Hay fotos que no se subieron. Reintentá o quitalas para guardar.';
    if (Object.keys(problems).length > 0) return showErrors(problems);

    setSaving(true);
    setErrors({});
    setMessage('');
    try {
      const result = await saveProduct(saved?.id ?? null, input);
      if (!result.ok) {
        showErrors(result.errors);
      } else if (isNew) {
        allowLeave.current = true;
        router.replace(`/admin/productos/${result.product.id}?creado=1`);
        return; // Stay disabled until the new page loads, so it cannot be created twice.
      } else {
        const next = createFormState(result.product, types);
        setSaved(result.product);
        setState(next);
        setBaseline(next);
        setMessage('Cambios guardados.');
      }
    } catch {
      showErrors({ form: 'No pudimos guardar. Revisá tu conexión y probá de nuevo: tus datos siguen acá.' });
    }
    setSaving(false);
  };

  const discard = () => {
    if (!window.confirm('¿Descartar los cambios sin guardar?')) return;
    setState(baseline);
    setUploads([]);
    setErrors({});
  };

  const saveLabel = saving ? 'Guardando…' : isUploading ? 'Subiendo fotos…' : isNew ? 'Crear producto' : 'Guardar';
  const slugPreview = state.slug || slugify(state.name) || 'nombre-del-producto';
  const checklist = [
    ['Al menos una foto', state.images.length > 0],
    ['Precio mayor a 0', hasVariants ? rows.some((row) => Number(row.price) > 0) : (priceCents ?? 0) > 0],
    ...(isPhysical ? [['Stock disponible', hasVariants ? rows.some((row) => Number(row.stock) > row.reservedStock) : Number(state.stock) > (saved?.reservedStock ?? 0)] as const] : []),
    ['Una categoría', state.categoryIds.length > 0],
    ['Descripción', state.description.trim() !== ''],
  ] as const;

  return (
    <form ref={formRef} className="pf" onSubmit={handleSubmit} noValidate
      onWheel={(event) => { if (event.target instanceof HTMLInputElement && event.target.type === 'number') event.target.blur(); }}>
      <Link href="/admin/productos" className="admin-edit-back-link">← Productos</Link>
      <header className="admin-edit-header">
        <div className="admin-edit-header-left">
          <h1 className="admin-page-title">{isNew ? 'Nuevo producto' : saved.name}</h1>
          {!isNew && <span className={`admin-badge ${saved.isVisible ? 'admin-badge-success' : 'admin-badge-neutral'}`}>{saved.isVisible ? 'Visible' : 'Oculto'}</span>}
        </div>
        <div className="admin-edit-header-actions">
          {!isNew && canDelete && <DeleteProductButton productId={saved.id} onDeleting={() => { allowLeave.current = true; }} onError={(form) => showErrors({ form })} />}
          {!isNew && saved.isVisible && <Link href={`/productos/${saved.slug}`} target="_blank" className="admin-btn admin-btn-secondary admin-btn-sm">Ver en tienda</Link>}
          {!isNew && saved.isVisible && <Link href={`/admin/productos/${saved.id}/compartir`} className="admin-btn admin-btn-secondary admin-btn-sm">Compartir en redes</Link>}
          <button type="submit" className="admin-btn admin-btn-primary admin-btn-sm" disabled={saving || isUploading}>{saveLabel}</button>
        </div>
      </header>

      <div role="status">
        {message && (
          <div className="pf-success">
            {message}
            {justCreated && message === 'Producto creado.' && <Link href="/admin/productos/new">Crear otro</Link>}
          </div>
        )}
      </div>
      {Object.keys(errors).length > 0 && (
        <div id="pf-errors" className="pf-errors" role="alert" tabIndex={-1}>
          {errors.form ?? (Object.keys(errors).length === 1 ? 'Falta corregir un dato para guardar.' : `Falta corregir ${Object.keys(errors).length} datos para guardar.`)}
        </div>
      )}

      <fieldset className="admin-edit-layout" disabled={saving}>
        <div className="admin-edit-main">
          <section className="admin-card" aria-label="Nombre y descripción">
            <TextField label="Nombre" {...text('name')} placeholder="Taza capibara de cerámica" autoFocus={isNew} />
            <TextField label="Descripción" {...text('description')} rows={6} placeholder="Material, medidas, cuidados y qué incluye" hint="Contá lo que un cliente preguntaría antes de comprar." />
          </section>

          <ImageField images={state.images} productName={state.name} uploads={uploads} error={errors.images}
            onImages={(change) => { setState((current) => ({ ...current, images: change(current.images) })); setMessage(''); setErrors(({ images: _images, ...rest }) => rest); }}
            onUploads={setUploads}
            onReplaced={(oldUrl, newUrl) => setState((current) => {
              const swap = <T extends { imageUrl: string }>(row: T) => (row.imageUrl === oldUrl ? { ...row, imageUrl: newUrl } : row);
              return { ...current, extras: current.extras.map(swap), rows: Object.fromEntries(Object.entries(current.rows).map(([key, row]) => [key, swap(row)])) };
            })} />

          <section className="admin-card" aria-labelledby="pf-price">
            <h2 id="pf-price" className="admin-card-title">Precio{isPhysical ? ' y stock' : ''}</h2>
            {hasVariants ? <p className="admin-form-hint">Este producto tiene variantes: el precio{isPhysical ? ' y el stock se cargan' : ' se carga'} en cada una, más abajo.</p> : (
              <div className="pf-grid">
                <NumberField label="Precio" prefix="$" step="0.01" {...text('price')}
                  hint={priceCents === 0 ? 'Con 0 la tienda muestra "Consultar precio" y no se puede comprar.' : undefined} />
                {priceCents !== 0 && <NumberField label="Precio de oferta (opcional)" prefix="$" step="0.01" {...text('priceOffer')} hint={discount ? `${discount}% de descuento` : undefined} />}
                {priceCents !== 0 && <NumberField label="Precio por transferencia (opcional)" prefix="$" step="0.01" {...text('priceTransfer')} />}
                {isPhysical && <NumberField label={isNew ? 'Stock inicial' : 'Stock'} {...text('stock')}
                  hint={saved?.reservedStock ? `${saved.reservedStock} reservadas por pedidos.` : Number(state.stock) === 0 ? 'Con 0 aparece como agotado.' : undefined} />}
              </div>
            )}
          </section>

          <VariantField state={state} types={types} errors={errors} onChange={update} onTypes={setTypes} />

          <section className="admin-card" aria-labelledby="pf-shipping">
            <h2 id="pf-shipping" className="admin-card-title">Tipo y envío</h2>
            <div className="pf-options" role="radiogroup" aria-label="Tipo de producto">
              {[['physical', 'Físico'], ['digital', 'Digital o servicio']].map(([value, label]) => (
                <label key={value} className="pf-option">
                  <input type="radio" name="productType" value={value} checked={state.productType === value} onChange={() => update({ productType: value })} />{label}
                </label>
              ))}
            </div>
            {isPhysical && (
              <>
                <label className="admin-checkbox-label">
                  <input type="checkbox" checked={state.hasFreeShipping} onChange={(event) => update({ hasFreeShipping: event.target.checked })} />
                  <span>Tiene envío gratis</span>
                </label>
                {state.hasFreeShipping && <p className="admin-field-help">Pagás vos el envío más barato que tengas para ese código postal. Si en el carrito hay otro producto sin envío gratis, el envío se cobra.</p>}
                <div className="pf-grid pf-grid--4">
                  <NumberField label="Peso (g)" {...text('weight')} />
                  <NumberField label="Largo (cm)" {...text('length')} />
                  <NumberField label="Ancho (cm)" {...text('width')} />
                  <NumberField label="Alto (cm)" {...text('height')} />
                </div>
                <p className="admin-form-hint">Peso y medidas son opcionales: el costo sale de <Link href="/admin/envios" target="_blank">Medios de envío</Link>.</p>
              </>
            )}
          </section>

          <details className="admin-card pf-more" open={moreOpen} onToggle={(event) => setMoreOpen(event.currentTarget.open)}>
            <summary><span className="admin-card-title">Buscadores y códigos</span><small>Opcional. Lo completamos con los datos del producto.</small></summary>
            <div className="pf-snippet" aria-label="Así se ve en Google">
              <span>…/productos/{slugPreview}</span>
              <strong>{state.seoTitle || `${state.name || 'Nombre del producto'} - Tendencia Shop`}</strong>
              <p>{(state.seoDescription || state.description || `Comprá ${state.name || 'este producto'} en Tendencia Shop`).slice(0, 160)}</p>
            </div>
            <TextField label="Título para buscadores" {...text('seoTitle')} hint={`${state.seoTitle.length} de 70 caracteres recomendados`} />
            <TextField label="Descripción para buscadores" {...text('seoDescription')} rows={3} hint={`${state.seoDescription.length} de 160 caracteres recomendados`} />
            <TextField label="Dirección en la tienda" {...text('slug')} placeholder={slugPreview}
              hint={!isNew && state.slug !== baseline.slug ? 'Ojo: los links que ya compartiste van a dejar de funcionar.' : `/productos/${slugPreview}`} />
            <div className="pf-grid">
              <TextField label="SKU" {...text('sku')} placeholder="Código interno" />
              <TextField label="Código de barras" {...text('barcode')} placeholder="EAN, UPC o ISBN" />
            </div>
          </details>
        </div>

        <div className="admin-edit-sidebar">
          <section className="admin-card" aria-labelledby="pf-visibility">
            <h2 id="pf-visibility" className="admin-card-title admin-card-title--sm">Visibilidad</h2>
            {([[true, 'Visible', 'Se ve en la tienda.'], [false, 'Oculto', 'Solo se ve en el admin.']] as const).map(([value, label, hint]) => (
              <label key={label} className="admin-visibility-group">
                <input type="radio" name="visibility" checked={state.isVisible === value} onChange={() => update({ isVisible: value })} />
                <span><span className="admin-visibility-label">{label}</span><span className="admin-visibility-desc">{hint}</span></span>
              </label>
            ))}
          </section>

          <section className="admin-card" aria-labelledby="pf-checklist">
            <h2 id="pf-checklist" className="admin-card-title admin-card-title--sm">Listo para vender</h2>
            <ul className="pf-checklist">
              {checklist.map(([label, done]) => <li key={label} className={done ? 'is-done' : undefined}><span aria-hidden="true">{done ? '✓' : '○'}</span>{label}<span className="pf-sr">{done ? ': completo' : ': falta'}</span></li>)}
            </ul>
          </section>

          <CategoryField initialCategories={categories} selected={state.categoryIds} onChange={(categoryIds) => update({ categoryIds })} />

          <section className="admin-card" aria-label="Etiqueta">
            <TextField label="Etiqueta" {...text('badge')} hint="Sirve para identificarlo en el admin. La tienda todavía no la muestra." />
            <div className="pf-options">
              {BADGES.filter((badge) => badge !== state.badge.trim()).map((badge) => <button key={badge} type="button" className="admin-btn admin-btn-secondary admin-btn-sm" onClick={() => update({ badge })}>{badge}</button>)}
            </div>
          </section>
        </div>
      </fieldset>

      {isDirty && (
        <div className="pf-savebar">
          <span>Cambios sin guardar</span>
          {!isNew && <button type="button" className="admin-btn admin-btn-secondary" onClick={discard} disabled={saving || isUploading}>Descartar</button>}
          <button type="submit" className="admin-btn admin-btn-primary" disabled={saving || isUploading}>{saveLabel}</button>
        </div>
      )}

      {leaveTo && (
        <Dialog title="¿Salir sin guardar?" onClose={() => setLeaveTo(null)}>
          <p className="admin-confirm-message">Si salís ahora, se pierden los cambios de este producto.</p>
          <div className="admin-confirm-actions">
            <button type="button" className="admin-btn admin-btn-secondary" onClick={() => setLeaveTo(null)}>Seguir editando</button>
            <button type="button" className="admin-btn admin-btn-danger" onClick={() => { allowLeave.current = true; router.push(leaveTo); }}>Salir sin guardar</button>
          </div>
        </Dialog>
      )}
    </form>
  );
}
