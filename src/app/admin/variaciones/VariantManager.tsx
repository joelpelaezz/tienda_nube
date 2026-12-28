'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  createManagedVariantOption,
  createManagedVariantType,
  toggleManagedVariantOption,
  toggleManagedVariantType,
  updateManagedVariantOption,
  updateManagedVariantType,
  type ManagedVariantOption,
  type ManagedVariantType,
  type VariantPresentation,
} from './actions';

const presentationLabels: Record<VariantPresentation, string> = { text: 'Texto', color: 'Color', image: 'Imagen' };
const DEFAULT_COLOR = '#0059d5';

type Run = (operation: () => Promise<unknown>, onSuccess?: () => void) => void;

const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

function PresentationSelect({ value, onChange }: { value: VariantPresentation; onChange: (value: VariantPresentation) => void }) {
  return (
    <select className="admin-input" aria-label="Cómo se muestra" value={value} onChange={(event) => onChange(event.target.value as VariantPresentation)}>
      {Object.entries(presentationLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  );
}

export default function VariantManager({ initialTypes: types }: { initialTypes: ManagedVariantType[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [presentation, setPresentation] = useState<VariantPresentation>('text');

  const run: Run = (operation, onSuccess) => {
    setError('');
    startTransition(async () => {
      try {
        await operation();
        onSuccess?.();
        router.refresh();
      } catch {
        // Next.js hides the original message in production.
        setError('No pudimos guardar el cambio. Recargá la página y probá de nuevo.');
      }
    });
  };

  const addType = (event: React.FormEvent) => {
    event.preventDefault();
    if (types.some((type) => sameName(type.name, name))) return setError(`Ya existe la propiedad "${name.trim()}".`);
    run(() => createManagedVariantType({ name, presentation }), () => setName(''));
  };

  return (
    <main className="admin-page admin-variants-page">
      <header className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Variaciones</h1>
          <p className="admin-page-subtitle">Las propiedades que podés usar en tus productos, como color o talle. Los cambios se ven en todos los productos que las usan.</p>
        </div>
      </header>

      {error && <div className="admin-error-box" role="alert">{error}</div>}

      <section className="admin-variants-create admin-card">
        <h2 className="admin-card-title">Nueva propiedad</h2>
        <form className="admin-variants-create-form" onSubmit={addType}>
          <input className="admin-input" aria-label="Nombre de la propiedad" value={name} onChange={(event) => setName(event.target.value)} placeholder="Material" required />
          <PresentationSelect value={presentation} onChange={setPresentation} />
          <button className="admin-btn admin-btn-primary" disabled={isPending} type="submit">Agregar propiedad</button>
        </form>
      </section>

      <section className="admin-variants-grid" aria-label="Propiedades de variantes">
        {types.map((type) => <TypeCard key={type.id} type={type} types={types} isPending={isPending} run={run} onError={setError} />)}
      </section>
    </main>
  );
}

function TypeCard({ type, types, isPending, run, onError }: {
  type: ManagedVariantType;
  types: ManagedVariantType[];
  isPending: boolean;
  run: Run;
  onError: (message: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(type.name);
  const [presentation, setPresentation] = useState(type.presentation);
  const [value, setValue] = useState('');
  const [colorHex, setColorHex] = useState(DEFAULT_COLOR);
  const isColor = type.presentation === 'color';

  const isTaken = (candidate: string, exceptId?: number) => {
    const taken = type.options.find((option) => option.id !== exceptId && sameName(option.value, candidate));
    if (taken) onError(`"${candidate.trim()}" ya existe en ${type.name}${taken.isActive ? '' : ', archivado: podés activarlo'}.`);
    return Boolean(taken);
  };

  const saveType = (event: React.FormEvent) => {
    event.preventDefault();
    if (types.some((other) => other.id !== type.id && sameName(other.name, name))) return onError(`Ya existe la propiedad "${name.trim()}".`);
    run(() => updateManagedVariantType(type.id, { name, presentation }), () => setEditing(false));
  };
  const addOption = (event: React.FormEvent) => {
    event.preventDefault();
    if (isTaken(value)) return;
    run(() => createManagedVariantOption({ variantTypeId: type.id, value, colorHex: isColor ? colorHex : undefined }), () => setValue(''));
  };

  return (
    <article className={`admin-card admin-variant-config-card ${!type.isActive ? 'is-archived' : ''}`}>
      {editing ? (
        <form className="admin-variant-edit" onSubmit={saveType}>
          <input className="admin-input" aria-label="Nombre" value={name} onChange={(event) => setName(event.target.value)} required autoFocus />
          <PresentationSelect value={presentation} onChange={setPresentation} />
          <button type="submit" className="admin-btn admin-btn-primary admin-btn-sm" disabled={isPending}>Guardar</button>
          <button type="button" className="admin-ghost-action" onClick={() => { setName(type.name); setPresentation(type.presentation); setEditing(false); }}>Cancelar</button>
        </form>
      ) : (
        <div className="admin-variant-config-header">
          <div className="admin-variant-config-heading">
            <h2>{type.name}</h2>
            <span>{presentationLabels[type.presentation]}{!type.isActive && ' · Archivada: no se ofrece en productos nuevos'}</span>
          </div>
          <button className="admin-ghost-action" onClick={() => setEditing(true)} type="button" aria-label={`Editar ${type.name}`}>Editar</button>
        </div>
      )}

      <div className="admin-variant-option-list">
        {type.options.length === 0 && <p className="admin-form-hint">Todavía no hay valores. Agregá el primero.</p>}
        {type.options.map((option) => <OptionRow key={option.id} option={option} isColor={isColor} isPending={isPending} run={run} isTaken={isTaken} />)}
      </div>

      <form className="admin-variant-add-option" onSubmit={addOption}>
        <input className="admin-input" aria-label={`Nuevo valor de ${type.name}`} value={value} onChange={(event) => setValue(event.target.value)} placeholder="Nuevo valor" required />
        {isColor && <input type="color" value={colorHex} onChange={(event) => setColorHex(event.target.value)} aria-label="Color del valor nuevo" />}
        <button className="admin-btn admin-btn-secondary admin-btn-sm" disabled={isPending} type="submit">Agregar</button>
      </form>

      <button className="admin-variant-archive" disabled={isPending} onClick={() => run(() => toggleManagedVariantType(type.id, !type.isActive))} type="button">{type.isActive ? 'Archivar propiedad' : 'Activar propiedad'}</button>
    </article>
  );
}

function OptionRow({ option, isColor, isPending, run, isTaken }: {
  option: ManagedVariantOption;
  isColor: boolean;
  isPending: boolean;
  run: Run;
  isTaken: (value: string, exceptId?: number) => boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(option.value);
  const [colorHex, setColorHex] = useState(option.colorHex);

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (isTaken(value, option.id)) return;
    run(() => updateManagedVariantOption(option.id, { value, colorHex: colorHex ?? undefined, imageUrl: option.imageUrl ?? undefined }), () => setEditing(false));
  };

  if (editing) {
    return (
      <form className="admin-variant-edit" onSubmit={save}>
        <input className="admin-input" aria-label="Valor" value={value} onChange={(event) => setValue(event.target.value)} required autoFocus />
        {isColor && <input type="color" aria-label="Color" value={colorHex ?? DEFAULT_COLOR} onChange={(event) => setColorHex(event.target.value)} />}
        <button type="submit" className="admin-btn admin-btn-primary admin-btn-sm" disabled={isPending}>Guardar</button>
        <button type="button" className="admin-ghost-action" onClick={() => { setValue(option.value); setColorHex(option.colorHex); setEditing(false); }}>Cancelar</button>
      </form>
    );
  }
  return (
    <div className={`admin-variant-config-option ${!option.isActive ? 'is-archived' : ''}`}>
      {isColor && <span className="admin-variant-color-swatch" style={{ backgroundColor: option.colorHex || '#d8dce3' }} title={option.colorHex ? undefined : 'Sin color definido'} />}
      <span>{option.value}</span>
      {!option.isActive && <em>Archivado</em>}
      <button className="admin-ghost-action" onClick={() => setEditing(true)} type="button" aria-label={`Editar ${option.value}`}>Editar</button>
      <button className="admin-ghost-action" disabled={isPending} onClick={() => run(() => toggleManagedVariantOption(option.id, !option.isActive))} type="button" aria-label={`${option.isActive ? 'Archivar' : 'Activar'} ${option.value}`}>{option.isActive ? 'Archivar' : 'Activar'}</button>
    </div>
  );
}
