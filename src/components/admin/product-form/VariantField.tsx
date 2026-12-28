'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createManagedVariantOption } from '@/app/admin/variaciones/actions';
import {
  MAX_VARIANT_TYPES, type FormErrors, type ProductFormState, type VariantRow, type VariantTypeOption,
  getAllRows, getMissingVariants, getVariantRows,
} from '@/lib/products/product-form';

type Props = {
  state: ProductFormState;
  types: VariantTypeOption[];
  errors: FormErrors;
  onChange: (patch: Partial<ProductFormState>) => void;
  onTypes: (types: VariantTypeOption[]) => void;
};

export default function VariantField({ state, types, errors, onChange, onTypes }: Props) {
  const [bulkPrice, setBulkPrice] = useState('');
  const rows = getVariantRows(state, types);
  const allRows = getAllRows(state, types);
  const notSold = allRows.filter((row) => state.excluded.includes(row.key));
  const missing = getMissingVariants(state, types);
  const available = types.filter((type) => type.isActive && !state.selection.some((item) => item.typeId === type.id));
  const tracksStock = state.productType !== 'digital';

  const setSelection = (selection: ProductFormState['selection']) => onChange({ selection });
  const toggleOption = (typeId: number, optionId: number) => setSelection(state.selection.map((item) => (
    item.typeId !== typeId ? item : {
      ...item,
      optionIds: item.optionIds.includes(optionId) ? item.optionIds.filter((id) => id !== optionId) : [...item.optionIds, optionId],
    }
  )));

  const updateRows = (changed: VariantRow[]) => {
    const byKey = new Map(changed.map((row) => [row.key, row]));
    onChange({
      extras: state.extras.map((row) => byKey.get(row.key) ?? row),
      rows: { ...state.rows, ...Object.fromEntries(changed.filter((row) => !row.key.startsWith('extra-')).map((row) => [row.key, row])) },
    });
  };
  const removeRow = (row: VariantRow) => onChange(row.key.startsWith('extra-')
    ? { extras: state.extras.filter((other) => other.key !== row.key), rows: { ...state.rows, [row.key]: row } }
    : { excluded: [...state.excluded, row.key] });
  const applyPrice = (onlyEmpty: boolean) => updateRows(rows
    .filter((row) => !onlyEmpty || !Number(row.price))
    .map((row) => ({ ...row, price: bulkPrice })));

  return (
    <section className="admin-card" aria-labelledby="pf-variants">
      <h2 id="pf-variants" className="admin-card-title">Variantes</h2>
      <p className="admin-form-hint">Usalas si el producto viene en distintos colores, talles o tamaños. Cada una tiene su precio y su stock.</p>

      {state.selection.map((item) => {
        const type = types.find((candidate) => candidate.id === item.typeId);
        if (!type) return null;
        return (
          <fieldset key={type.id} className="pf-property">
            <legend>{type.name}{!type.isActive && ' (archivada)'}</legend>
            <button type="button" className="admin-ghost-action pf-property-remove" onClick={() => setSelection(state.selection.filter((other) => other !== item))}>
              Quitar {type.name.toLowerCase()}
            </button>
            <div className="pf-options">
              {type.options.filter((option) => option.isActive || item.optionIds.includes(option.id)).map((option) => (
                <label key={option.id} className="pf-option">
                  <input type="checkbox" checked={item.optionIds.includes(option.id)} onChange={() => toggleOption(type.id, option.id)} />
                  {option.colorHex && <span className="admin-variant-color-swatch" style={{ backgroundColor: option.colorHex }} aria-hidden="true" />}
                  {option.value}
                </label>
              ))}
            </div>
            <NewOption type={type} onCreated={(option) => {
              onTypes(types.map((other) => (other.id === type.id ? { ...other, options: [...other.options, option] } : other)));
              toggleOption(type.id, option.id);
            }} />
          </fieldset>
        );
      })}

      {state.selection.length < MAX_VARIANT_TYPES && available.length > 0 && (
        <div className="pf-options" role="group" aria-label="Agregar propiedad">
          {available.map((type) => (
            <button key={type.id} type="button" className="admin-btn admin-btn-secondary admin-btn-sm"
              onClick={() => setSelection([...state.selection, { typeId: type.id, optionIds: [] }])}>+ {type.name}</button>
          ))}
        </div>
      )}
      <p className="admin-form-hint">Hasta {MAX_VARIANT_TYPES} propiedades por producto. <Link href="/admin/variaciones" target="_blank">Administrar propiedades</Link></p>

      {errors.variants && <p className="admin-field-error" role="alert" data-invalid tabIndex={-1}>{errors.variants}</p>}
      {missing.length > 0 && (
        <p className="pf-notice" role="status">
          Al guardar {missing.length === 1 ? 'deja de venderse 1 variante' : `dejan de venderse ${missing.length} variantes`}: {missing.map((row) => row.name).join(', ')}. Su historial y sus pedidos se conservan.
        </p>
      )}

      {rows.length > 0 && (
        <>
          {rows.length > 1 && (
            <div className="pf-inline pf-bulk">
              <input type="number" min="0" step="0.01" inputMode="decimal" className="admin-input" aria-label="Precio para varias variantes" placeholder="Mismo precio"
                value={bulkPrice} onChange={(event) => setBulkPrice(event.target.value)} />
              <button type="button" className="admin-btn admin-btn-secondary admin-btn-sm" disabled={!bulkPrice} onClick={() => applyPrice(false)}>Aplicar a todas</button>
              <button type="button" className="admin-btn admin-btn-secondary admin-btn-sm" disabled={!bulkPrice} onClick={() => applyPrice(true)}>Solo a las que no tienen precio</button>
            </div>
          )}
          <table className="pf-variants">
            <thead><tr><th>Variante</th><th>Precio</th><th>Oferta</th>{tracksStock && <th>Stock</th>}<th>Foto</th><th><span className="pf-sr">Quitar</span></th></tr></thead>
            <tbody>
              {rows.map((row, index) => {
                const error = errors[`variants.${index}`];
                const patch = (changes: Partial<VariantRow>) => updateRows([{ ...row, ...changes }]);
                return (
                  <tr key={row.key}>
                    <th scope="row">{row.name}{error && <span className="admin-field-error" id={`pf-variant-${index}`}>{error}</span>}</th>
                    <td data-label="Precio"><input type="number" min="0" step="0.01" inputMode="decimal" className="admin-input" aria-label={`Precio de ${row.name}`}
                      aria-invalid={error ? true : undefined} aria-describedby={error ? `pf-variant-${index}` : undefined} value={row.price} onChange={(event) => patch({ price: event.target.value })} /></td>
                    <td data-label="Oferta"><input type="number" min="0" step="0.01" inputMode="decimal" className="admin-input" aria-label={`Oferta de ${row.name}`} placeholder="Sin oferta"
                      value={row.priceOffer} onChange={(event) => patch({ priceOffer: event.target.value })} /></td>
                    {tracksStock && (
                      <td data-label="Stock">{row.id == null
                        ? <input type="number" min="0" step="1" inputMode="numeric" className="admin-input" aria-label={`Stock de ${row.name}`} value={row.stock} onChange={(event) => patch({ stock: event.target.value })} />
                        : <Link href="/admin/inventario" target="_blank" title="Se cambia desde Inventario">{row.stock}</Link>}</td>
                    )}
                    <td data-label="Foto">
                      <select className="admin-input" aria-label={`Foto de ${row.name}`} value={state.images.some((image) => image.url === row.imageUrl) ? row.imageUrl : ''}
                        onChange={(event) => patch({ imageUrl: event.target.value })}>
                        <option value="">Principal</option>
                        {state.images.map((image, position) => <option key={image.url} value={image.url}>Foto {position + 1}{image.alt ? `: ${image.alt.slice(0, 30)}` : ''}</option>)}
                      </select>
                    </td>
                    <td><button type="button" className="pf-remove" onClick={() => removeRow(row)} aria-label={`No vender ${row.name}`} title="No vender esta variante">×</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="admin-form-hint">Con precio 0 la variante se ve, pero no se puede comprar.{tracksStock && rows.some((row) => row.id != null) && ' El stock de las que ya existen se cambia desde Inventario.'}</p>
        </>
      )}
      {notSold.length > 0 && (
        <div className="pf-not-sold">
          <span>No se venden:</span>
          {notSold.map((row) => (
            <button key={row.key} type="button" className="admin-btn admin-btn-secondary admin-btn-sm" onClick={() => onChange({ excluded: state.excluded.filter((key) => key !== row.key) })}>+ {row.name}</button>
          ))}
        </div>
      )}
    </section>
  );
}

function NewOption({ type, onCreated }: { type: VariantTypeOption; onCreated: (option: VariantTypeOption['options'][number]) => void }) {
  const [value, setValue] = useState('');
  const [colorHex, setColorHex] = useState('#0059d5');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const isColor = type.presentation === 'color';

  const create = async () => {
    const name = value.trim();
    if (!name || saving) return;
    if (type.options.some((option) => option.value.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) {
      return setError(`"${name}" ya existe en ${type.name}.`);
    }
    setSaving(true);
    setError('');
    try {
      const option = await createManagedVariantOption({ variantTypeId: type.id, value: name, colorHex: isColor ? colorHex : undefined });
      onCreated({ id: option.id, value: option.value, colorHex: option.colorHex, isActive: option.isActive });
      setValue('');
    } catch {
      setError('No pudimos agregar el valor. Probá de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="pf-inline pf-new-option">
        <input className="admin-input" aria-label={`Nuevo valor de ${type.name}`} placeholder="Otro valor" value={value} onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void create(); } }} />
        {isColor && <input type="color" aria-label="Color del valor nuevo" value={colorHex} onChange={(event) => setColorHex(event.target.value)} />}
        <button type="button" className="admin-btn admin-btn-secondary admin-btn-sm" onClick={create} disabled={!value.trim() || saving}>Agregar</button>
      </div>
      {error && <p className="admin-field-error" role="alert">{error}</p>}
    </>
  );
}
