'use client';

import { useEffect, useState } from 'react';
import { getSettings, saveSettings } from '../actions';
import ConfigSectionShell from '../components/ConfigSectionShell';
import { SelectField, TextAreaField, TextField, ToggleField } from '../components/fields';
import { DEFAULT_TRACKING_MESSAGE } from '@/lib/checkout-messages';
import { DEFAULT_ORDER_EXPIRY_DAYS, ORDER_EXPIRY_DAYS_OPTIONS } from '@/lib/orders/expiry';

type CheckoutOptions = {
  checkoutRequirePhone: boolean;
  checkoutNoteEnabled: boolean;
  checkoutNoteLabel: string;
  checkoutNoteRequired: boolean;
  checkoutTrackingMessage: string;
  orderExpiryDays: number;
  orderEmailsCustomer: boolean;
  orderEmailsMerchant: boolean;
};

const EMPTY: CheckoutOptions = {
  checkoutRequirePhone: false,
  checkoutNoteEnabled: true,
  checkoutNoteLabel: 'Notas del pedido',
  checkoutNoteRequired: false,
  checkoutTrackingMessage: DEFAULT_TRACKING_MESSAGE,
  orderExpiryDays: DEFAULT_ORDER_EXPIRY_DAYS,
  orderEmailsCustomer: true,
  orderEmailsMerchant: true,
};

// C4-TRACE: checkout options section controls what the buyer must provide.
export default function OpcionesCheckoutPage() {
  const [values, setValues] = useState<CheckoutOptions>(EMPTY);
  const [storeEmail, setStoreEmail] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getSettings().then((settings) => {
      setStoreEmail(settings.storeEmail);
      setValues({
        checkoutRequirePhone: settings.checkoutRequirePhone,
        checkoutNoteEnabled: settings.checkoutNoteEnabled,
        checkoutNoteLabel: settings.checkoutNoteLabel,
        checkoutNoteRequired: settings.checkoutNoteRequired,
        checkoutTrackingMessage: settings.checkoutTrackingMessage,
        orderExpiryDays: settings.orderExpiryDays,
        orderEmailsCustomer: settings.orderEmailsCustomer,
        orderEmailsMerchant: settings.orderEmailsMerchant,
      });
      setLoading(false);
    });
  }, []);

  const update = <K extends keyof CheckoutOptions>(key: K, value: CheckoutOptions[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const handleSave = async () => {
    await saveSettings({
      checkoutRequirePhone: values.checkoutRequirePhone,
      checkoutNoteEnabled: values.checkoutNoteEnabled,
      checkoutNoteLabel: values.checkoutNoteLabel,
      checkoutNoteRequired: values.checkoutNoteRequired,
      checkoutTrackingMessage: values.checkoutTrackingMessage,
      orderExpiryDays: values.orderExpiryDays,
      orderEmailsCustomer: values.orderEmailsCustomer,
      orderEmailsMerchant: values.orderEmailsMerchant,
    });
  };

  if (loading) {
    return <div className="admin-page-loading">Cargando...</div>;
  }

  return (
    <ConfigSectionShell
      title="Opciones del checkout"
      description="Qué le pedís a tu cliente, cuánto esperás el pago y qué emails se envían."
      onSave={handleSave}
    >
      <div className="admin-card">
        <div className="admin-card-header">
          <h2 className="admin-card-title">Información del cliente</h2>
        </div>
        <div className="admin-card-body">
          <ToggleField
            label="Pedir teléfono de contacto"
            description="El teléfono se vuelve obligatorio para completar el pedido."
            checked={values.checkoutRequirePhone}
            onChange={(checked) => update('checkoutRequirePhone', checked)}
          />
        </div>
      </div>

      <div className="admin-card" style={{ marginTop: '16px' }}>
        <div className="admin-card-header">
          <h2 className="admin-card-title">Nota del cliente</h2>
        </div>
        <div className="admin-card-body">
          <ToggleField
            label="Mostrar el campo de notas"
            description="Tu cliente puede dejar indicaciones sobre el pedido."
            checked={values.checkoutNoteEnabled}
            onChange={(checked) => update('checkoutNoteEnabled', checked)}
          />
          {values.checkoutNoteEnabled && (
            <>
              <TextField
                id="config-checkout-note-label"
                label="Nombre del campo"
                value={values.checkoutNoteLabel}
                onChange={(value) => update('checkoutNoteLabel', value)}
                placeholder="Notas del pedido"
                style={{ marginTop: '16px' }}
              />
              <label className="admin-checkbox-label" style={{ marginTop: '12px' }}>
                <input
                  type="checkbox"
                  checked={values.checkoutNoteRequired}
                  onChange={(event) => update('checkoutNoteRequired', event.target.checked)}
                />
                <span>Marcar el campo como obligatorio</span>
              </label>
            </>
          )}
        </div>
      </div>

      <div className="admin-card" style={{ marginTop: '16px' }}>
        <div className="admin-card-header">
          <h2 className="admin-card-title">Pedidos sin pagar</h2>
        </div>
        <div className="admin-card-body">
          <SelectField
            id="config-order-expiry"
            label="Cancelar el pedido si no lo pagan en"
            value={String(values.orderExpiryDays)}
            onChange={(value) => update('orderExpiryDays', Number(value))}
            options={ORDER_EXPIRY_DAYS_OPTIONS.map((days) => ({ value: String(days), label: days ? `${days} días` : 'No cancelar nunca' }))}
            hint="El stock reservado vuelve a estar a la venta. Se revisa una vez por día. Si te pagan por transferencia, confirmá el pago antes de ese plazo."
          />
        </div>
      </div>

      <div className="admin-card" style={{ marginTop: '16px' }}>
        <div className="admin-card-header">
          <h2 className="admin-card-title">Emails de los pedidos</h2>
        </div>
        <div className="admin-card-body">
          <ToggleField
            label="Avisarle a tu cliente"
            description="Cuando se registra un pedido por transferencia o WhatsApp, cuando se confirma el pago, cuando lo marcás como enviado y si se cancela."
            checked={values.orderEmailsCustomer}
            onChange={(checked) => update('orderEmailsCustomer', checked)}
          />
          <ToggleField
            label="Avisarme de los pedidos nuevos"
            description={storeEmail ? `Los avisos llegan a ${storeEmail}.` : 'Cargá el email en Datos de la tienda para recibirlos.'}
            checked={values.orderEmailsMerchant}
            onChange={(checked) => update('orderEmailsMerchant', checked)}
            style={{ marginTop: '16px' }}
          />
        </div>
      </div>

      <div className="admin-card" style={{ marginTop: '16px' }}>
        <div className="admin-card-header">
          <h2 className="admin-card-title">Mensaje en la página de seguimiento</h2>
        </div>
        <div className="admin-card-body">
          <TextAreaField
            id="config-checkout-tracking-message"
            label="Mensaje para tus clientes"
            value={values.checkoutTrackingMessage}
            onChange={(value) => update('checkoutTrackingMessage', value)}
            placeholder="¡Gracias por tu compra! Enviaremos tu pedido a la brevedad."
            rows={3}
            hint="Esta página permite a tu cliente saber el estado del envío."
          />
        </div>
      </div>
    </ConfigSectionShell>
  );
}
