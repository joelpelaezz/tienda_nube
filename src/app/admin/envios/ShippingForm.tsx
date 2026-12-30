'use client';

import { type FormEvent, useEffect, useRef, useState, useTransition } from 'react';
import { needsAddress } from '@/lib/checkout-contact';
import { MAX_ZONES, createZone, validateShippingForm, type ShippingErrors, type ShippingForm as Form, type ShippingZoneForm } from '@/lib/shipping-rules';
import { saveShippingMethod, type ShippingResult } from './actions';

type FieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  placeholder?: string;
  money?: boolean;
};

function Field({ id, label, value, onChange, error, hint, placeholder, money }: FieldProps) {
  const described = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="ship-field">
      <label className="admin-form-label" htmlFor={id}>{label}</label>
      <div className={money ? 'ship-money' : undefined}>
        <input id={id} className={`admin-input ${error ? 'admin-input--error' : ''}`} value={value} onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder} inputMode={money ? 'decimal' : undefined} aria-invalid={Boolean(error)} aria-describedby={described} autoComplete="off" />
      </div>
      {error && <p id={`${id}-error`} className="ship-error">{error}</p>}
      {hint && <p id={`${id}-hint`} className="admin-field-help">{hint}</p>}
    </div>
  );
}

export default function ShippingForm({ initial, onCancel, onSaved }: { initial: Form; onCancel: () => void; onSaved: (result: ShippingResult) => void }) {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<ShippingErrors>({});
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [isPending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const isDirty = JSON.stringify(form) !== JSON.stringify(initial);

  useEffect(() => { titleRef.current?.focus(); }, []);
  useEffect(() => {
    if (attempts > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [attempts]);
  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  // A corrected field stops being marked at once.
  const clearErrors = (keys: string[]) => {
    setError('');
    setErrors((current) => (keys.some((key) => key in current) ? Object.fromEntries(Object.entries(current).filter(([key]) => !keys.includes(key))) : current));
  };
  const update = (values: Partial<Form>) => {
    clearErrors(Object.keys(values));
    setForm((current) => ({ ...current, ...values }));
  };
  const updateZone = (index: number, values: Partial<ShippingZoneForm>) => {
    clearErrors(Object.keys(values).map((key) => `zones.${index}.${key}`));
    setForm((current) => ({ ...current, zones: current.zones.map((zone, position) => (position === index ? { ...zone, ...values } : zone)) }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const check = validateShippingForm(form);
    setErrors(check.ok ? {} : check.errors);
    if (!check.ok) return setAttempts((count) => count + 1);
    startTransition(async () => {
      const result = await saveShippingMethod(form).catch((): ShippingResult => ({ ok: false, error: 'No pudimos guardar. Probá de nuevo en un momento.' }));
      if (result.ok) return onSaved(result);
      setErrors(result.errors ?? {});
      setError(result.error);
      setAttempts((count) => count + 1);
    });
  };

  const cancel = () => {
    if (!isDirty || window.confirm('Se pierden los cambios que no guardaste. ¿Salir igual?')) onCancel();
  };

  return (
    <form ref={formRef} className="ship" onSubmit={submit} noValidate>
      <button type="button" className="admin-edit-back-link ship-back" onClick={cancel}>← Medios de envío</button>
      <h2 ref={titleRef} tabIndex={-1} className="ship-title">{initial.id === null ? 'Nuevo medio de envío' : `Editar ${initial.name}`}</h2>
      {error && <p className="admin-alert-error" role="alert">{error}</p>}

      <section className="admin-card">
        <div className="ship-fields">
          <Field id="ship-name" label="Nombre" value={form.name} onChange={(name) => update({ name })} error={errors.name}
            hint={needsAddress(form.name || 'Envío') ? 'Al comprar, se pide la dirección de entrega.' : 'Como es un retiro, no se pide la dirección de entrega.'} />
          <Field id="ship-days" label="Cuándo llega" value={form.estimatedDays} onChange={(estimatedDays) => update({ estimatedDays })} placeholder="Ej. 3 a 7 días hábiles" hint="Opcional. El comprador lo ve junto al precio." />
        </div>
      </section>

      <section className="admin-card">
        <fieldset className="ship-modes">
          <legend className="admin-card-title">¿Cuánto cuesta?</legend>
          <label><input type="radio" name="ship-mode" checked={!form.byZone} onChange={() => update({ byZone: false })} /><span><strong>Un solo precio</strong><span className="ship-muted">El mismo para todo el país</span></span></label>
          <label><input type="radio" name="ship-mode" checked={form.byZone} onChange={() => update({ byZone: true, zones: form.zones.length > 0 ? form.zones : [createZone()] })} /><span><strong>Según la zona</strong><span className="ship-muted">Un precio para cada grupo de códigos postales</span></span></label>
        </fieldset>

        {form.byZone && (
          <>
            {errors.zones && <p className="ship-error" role="alert">{errors.zones}</p>}
            <p className="admin-field-help">En los códigos podés poner números sueltos (1425), el comienzo (14) o un rango (1000-1499), separados por comas. Si un código entra en dos zonas, vale la más chica.</p>
            {form.zones.map((zone, index) => {
              const id = `ship-zone-${index}`;
              const at = (field: string) => errors[`zones.${index}.${field}`];
              return (
                <fieldset key={index} className="ship-zone">
                  <legend>{zone.name.trim() || `Zona ${index + 1}`}</legend>
                  <div className="ship-fields">
                    <Field id={`${id}-name`} label="Zona" value={zone.name} onChange={(name) => updateZone(index, { name })} placeholder="Ej. CABA" error={at('name')} />
                    <Field id={`${id}-codes`} label="Códigos postales" value={zone.codes} onChange={(codes) => updateZone(index, { codes })} placeholder="Ej. 1000-1499" error={at('codes')} />
                    <Field id={`${id}-cost`} label="Costo" value={zone.cost} onChange={(cost) => updateZone(index, { cost })} placeholder="0 = gratis" error={at('cost')} money />
                    <Field id={`${id}-free`} label="Gratis desde (opcional)" value={zone.freeFrom} onChange={(freeFrom) => updateZone(index, { freeFrom })} error={at('freeFrom')} money />
                    <Field id={`${id}-days`} label="Cuándo llega (opcional)" value={zone.estimatedDays} onChange={(estimatedDays) => updateZone(index, { estimatedDays })} placeholder={form.estimatedDays || 'Ej. 24 horas'} />
                  </div>
                  <div className="ship-zone-foot">
                    <label className="admin-checkbox-label"><input type="checkbox" checked={zone.isActive} onChange={(event) => updateZone(index, { isActive: event.target.checked })} /><span>Usar esta zona</span></label>
                    <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm admin-btn-danger-text" onClick={() => { setErrors({}); update({ zones: form.zones.filter((_, position) => position !== index) }); }} aria-label={`Quitar ${zone.name.trim() || `la zona ${index + 1}`}`}>Quitar</button>
                  </div>
                </fieldset>
              );
            })}
            <button type="button" className="admin-btn admin-btn-secondary" disabled={form.zones.length >= MAX_ZONES} onClick={() => update({ zones: [...form.zones, createZone()] })}>Agregar otra zona</button>
            <label className="admin-checkbox-label ship-rest"><input type="checkbox" checked={form.reachesRest} onChange={(event) => update({ reachesRest: event.target.checked })} /><span>También envío al resto del país</span></label>
          </>
        )}

        {(!form.byZone || form.reachesRest) && (
          <div className="ship-fields">
            <Field id="ship-cost" label={form.byZone ? 'Costo al resto del país' : 'Costo'} value={form.cost} onChange={(cost) => update({ cost })} placeholder="0 = gratis" error={errors.cost} money />
            <Field id="ship-free" label="Gratis desde (opcional)" value={form.freeFrom} onChange={(freeFrom) => update({ freeFrom })} error={errors.freeFrom} hint="Si la compra llega a este monto, el envío no se cobra." money />
          </div>
        )}
      </section>

      <div className="ship-save">
        <label className="ship-switch"><input type="checkbox" role="switch" checked={form.isActive} onChange={(event) => update({ isActive: event.target.checked })} /><span>Ofrecer en la tienda</span></label>
        <div>
          <button type="button" className="admin-btn admin-btn-secondary" onClick={cancel} disabled={isPending}>Cancelar</button>
          <button type="submit" className="admin-btn admin-btn-primary" disabled={isPending}>{isPending ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </div>
    </form>
  );
}
