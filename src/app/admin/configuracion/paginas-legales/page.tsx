'use client';

import { useEffect, useState } from 'react';
import { getDefaultPrivacy, getDefaultTerms } from '@/lib/legal';
import { getSettings, saveSettings, type StoreSettings } from '../actions';
import ConfigSectionShell from '../components/ConfigSectionShell';
import { TextAreaField, TextField } from '../components/fields';

const TEXTS = [
  { key: 'legalTermsText', title: 'Términos y condiciones', href: '/terminos', getDefault: getDefaultTerms },
  { key: 'legalPrivacyText', title: 'Política de privacidad', href: '/privacidad', getDefault: getDefaultPrivacy },
] as const;

export default function LegalPagesPage() {
  const [values, setValues] = useState<StoreSettings | null>(null);

  useEffect(() => {
    getSettings().then(setValues);
  }, []);

  if (!values) return <div className="admin-page-loading">Cargando...</div>;

  const update = (changes: Partial<StoreSettings>) => setValues((current) => current && { ...current, ...changes });

  const handleSave = async () => {
    const legalName = values.legalName.trim();
    const legalTaxId = values.legalTaxId.trim();
    await saveSettings({ legalName, legalTaxId, legalTermsText: values.legalTermsText.trim(), legalPrivacyText: values.legalPrivacyText.trim() });
  };

  return (
    <ConfigSectionShell
      title="Páginas legales"
      description="Términos y condiciones, privacidad y los datos del titular."
      onSave={handleSave}
    >
      <div className="admin-card">
        <div className="admin-card-header"><h2 className="admin-card-title">Titular de la tienda</h2></div>
        <div className="admin-card-body">
          <TextField id="legal-name" label="Nombre o razón social" value={values.legalName} onChange={(legalName) => update({ legalName })} />
          <TextField
            id="legal-tax-id"
            label="CUIT"
            value={values.legalTaxId}
            onChange={(legalTaxId) => update({ legalTaxId })}
            placeholder="20-12345678-9"
            hint="Se muestran en los dos textos modelo, junto con la dirección de Datos de la tienda."
            style={{ marginTop: '16px' }}
          />
        </div>
      </div>

      {TEXTS.map(({ key, title, href, getDefault }) => {
        const model = getDefault(values);
        const isModel = !values[key].trim();
        return (
          <div key={key} className="admin-card" style={{ marginTop: '16px' }}>
            <div className="admin-card-header">
              <h2 className="admin-card-title">{title}</h2>
              <a href={href} target="_blank" className="admin-link">Ver en la tienda</a>
            </div>
            <div className="admin-card-body">
              <TextAreaField
                id={`legal-${key}`}
                label={isModel ? 'Texto modelo' : 'Tu texto'}
                value={isModel ? model : values[key]}
                // The untouched model is not saved, so it keeps following the store data.
                onChange={(text) => update({ [key]: text === model ? '' : text })}
                rows={16}
                hint="Empezá un renglón con ## para escribir un título, o con - para una lista. Antes de vender, pedile a tu abogado o contador que revise el texto."
              />
              {!isModel && (
                <button type="button" className="admin-btn admin-btn-secondary" style={{ marginTop: '12px' }} onClick={() => update({ [key]: '' })}>
                  Volver al texto modelo
                </button>
              )}
            </div>
          </div>
        );
      })}
    </ConfigSectionShell>
  );
}
