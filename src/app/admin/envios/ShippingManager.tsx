'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import NavIcon from '@/components/admin/NavIcon';
import { needsAddress } from '@/lib/checkout-contact';
import {
  createShippingForm, describeShipping, isValidPostalCode, parseAmount, quoteMethod, toShippingForm,
  type ShippingForm as Form, type ShippingMethodPrices, type ShippingRulePrices,
} from '@/lib/shipping-rules';
import { formatPrice } from '@/lib/utils/format';
import { deleteShippingMethod, moveShippingMethod, setShippingMethodActive, type ShippingResult } from './actions';
import ShippingForm from './ShippingForm';

export type ShippingMethod = ShippingMethodPrices & { id: number; rules: ShippingRulePrices[] };

const FAILED: ShippingResult = { ok: false, error: 'No pudimos guardar el cambio. Recargá la página y probá de nuevo.' };

export default function ShippingManager({ methods }: { methods: ShippingMethod[] }) {
  const [editing, setEditing] = useState<Form | null>(null);
  const [result, setResult] = useState<ShippingResult | null>(null);
  const [isPending, startTransition] = useTransition();
  const messages = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (result) messages.current?.scrollIntoView({ block: 'nearest' });
  }, [result]);

  const run = (action: () => Promise<ShippingResult>) => {
    setResult(null);
    startTransition(async () => setResult(await action().catch(() => FAILED)));
  };

  const edit = (form: Form) => {
    setResult(null);
    setEditing(form);
  };

  if (editing) {
    return <ShippingForm initial={editing} onCancel={() => setEditing(null)} onSaved={(saved) => { setEditing(null); setResult(saved); }} />;
  }

  const hasActive = methods.some((method) => method.isActive && describeShipping(method, method.rules).length > 0);

  return (
    <div className="ship">
      <div ref={messages} className="ship-messages">
        <div role="status">{result?.ok && <p className="ship-success">{result.message}</p>}</div>
        {result && !result.ok && <p className="admin-alert-error" role="alert">{result.error}</p>}
      </div>

      {!hasActive && (
        <p className="ship-warning">Hoy no ofrecés ningún envío: quien compra no puede elegir cómo recibir el pedido.</p>
      )}

      <div className="ship-add">
        <button type="button" className="admin-btn admin-btn-primary" onClick={() => edit(createShippingForm('delivery'))}>Agregar envío a domicilio</button>
        <button type="button" className="admin-btn admin-btn-secondary" onClick={() => edit(createShippingForm('pickup'))}>Agregar retiro en persona</button>
      </div>

      {methods.length > 0 && (
        <ul className="ship-list">
          {methods.map((method, index) => {
            const lines = describeShipping(method, method.rules);
            return (
              <li key={method.id} className="admin-card ship-method">
                <div className="ship-method-head">
                  <div>
                    <h2 className="admin-card-title">{method.name}</h2>
                    {method.estimatedDays && <p className="ship-muted">{method.estimatedDays}</p>}
                  </div>
                  <label className="ship-switch">
                    <input type="checkbox" role="switch" checked={method.isActive} disabled={isPending} aria-label={`Ofrecer ${method.name} en la tienda`}
                      onChange={(event) => { const { checked } = event.target; run(() => setShippingMethodActive(method.id, checked)); }} />
                    <span>{method.isActive ? 'Se ofrece' : 'Pausado'}</span>
                  </label>
                </div>
                {lines.length > 0 ? (
                  <dl className="ship-prices">
                    {lines.map((line, lineIndex) => (
                      <div key={lineIndex}>
                        <dt>{needsAddress(method.name) || lines.length > 1 ? line.place : 'Se retira en persona'}</dt>
                        <dd><strong>{line.price}</strong>{line.freeFrom && <span className="ship-muted">Gratis desde {line.freeFrom}</span>}</dd>
                      </div>
                    ))}
                  </dl>
                ) : <p className="ship-warning">No llega a ningún lugar. Editalo e indicá a dónde enviás.</p>}
                <div className="ship-actions">
                  <button type="button" className="admin-btn admin-btn-secondary admin-btn-sm" disabled={isPending} onClick={() => edit(toShippingForm(method.id, method, method.rules))} aria-label={`Editar ${method.name}`}>Editar</button>
                  {methods.length > 1 && (
                    <>
                      <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" disabled={isPending || index === 0} onClick={() => run(() => moveShippingMethod(method.id, 'up'))} aria-label={`Subir ${method.name}`}>↑ Subir</button>
                      <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" disabled={isPending || index === methods.length - 1} onClick={() => run(() => moveShippingMethod(method.id, 'down'))} aria-label={`Bajar ${method.name}`}>↓ Bajar</button>
                    </>
                  )}
                  <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm admin-btn-danger-text ship-delete" disabled={isPending} aria-label={`Borrar ${method.name}`}
                    onClick={() => { if (window.confirm(`¿Borrar "${method.name}"? No se puede deshacer.`)) run(() => deleteShippingMethod(method.id)); }}>Borrar</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {methods.length > 0 && <ShippingTester methods={methods} />}
    </div>
  );
}

/** Uses the same rule as the store, so what it shows is what the buyer gets. */
function ShippingTester({ methods }: { methods: ShippingMethod[] }) {
  const [postalCode, setPostalCode] = useState('');
  const [amount, setAmount] = useState('');
  const subtotal = amount.trim() ? parseAmount(amount) : 0;
  const quotes = methods.filter((method) => method.isActive).flatMap((method) => {
    const quote = quoteMethod(method, method.rules, postalCode, subtotal ?? 0);
    return quote ? [{ id: method.id, name: method.name, ...quote }] : [];
  });

  return (
    <section className="admin-card ship-tester" aria-labelledby="ship-tester-title">
      <h2 id="ship-tester-title" className="admin-card-title"><NavIcon name="search" /> Probar un código postal</h2>
      <p className="ship-muted">Mirá qué le aparece a un comprador de ese lugar.</p>
      <div className="ship-fields">
        <label className="admin-labeled-field"><span>Código postal</span>
          <input className="admin-input" value={postalCode} onChange={(event) => setPostalCode(event.target.value)} placeholder="Ej. 1425" autoComplete="off" maxLength={12} />
        </label>
        <label className="admin-labeled-field"><span>Total de la compra (opcional)</span>
          <input className="admin-input" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Ej. 35.000" inputMode="decimal" autoComplete="off" />
        </label>
      </div>
      <div aria-live="polite">
        {!postalCode.trim() ? null
          : !isValidPostalCode(postalCode) ? <p className="ship-muted">Escribí los 4 números del código postal.</p>
          : subtotal === null ? <p className="ship-muted">Revisá el total de la compra.</p>
          : quotes.length === 0 ? <p className="ship-warning">No le aparece ningún envío.</p>
          : (
            <ul className="ship-quotes">
              {quotes.map((quote) => (
                <li key={quote.id}><span>{quote.name}{quote.estimatedDays && <span className="ship-muted"> · {quote.estimatedDays}</span>}</span><strong>{quote.cost === 0 ? 'Gratis' : formatPrice(quote.cost)}</strong></li>
              ))}
            </ul>
          )}
      </div>
    </section>
  );
}
