'use client';

import { useEffect, useState } from 'react';
import { normalizeAnalyticsId, normalizeSiteVerification } from '@/lib/analytics';
import '@/components/admin/product-form/product-form.css'; // The preview of the search result.
import { getSettings, saveSettings, type StoreSettings } from '../actions';
import ConfigSectionShell from '../components/ConfigSectionShell';
import { TextAreaField, TextField } from '../components/fields';

type GoogleSettings = Pick<StoreSettings, 'googleAnalyticsId' | 'googleSiteVerification' | 'homeSeoTitle' | 'homeSeoDescription'>;
type Loaded = GoogleSettings & { publicSiteUrl: string; hasOwnPrivacy: boolean };

export default function GooglePage() {
  const [values, setValues] = useState<Loaded | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof GoogleSettings, string>>>({});
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true; // A late response must not replace what was already typed.
    getSettings()
      .then(({ googleAnalyticsId, googleSiteVerification, homeSeoTitle, homeSeoDescription, publicSiteUrl, legalPrivacyText }) =>
        active && setValues({ googleAnalyticsId, googleSiteVerification, homeSeoTitle, homeSeoDescription, publicSiteUrl, hasOwnPrivacy: Boolean(legalPrivacyText) }))
      .catch(() => active && setLoadFailed(true));
    return () => { active = false; };
  }, []);

  if (loadFailed) return <div className="admin-error-box" role="alert">No pudimos cargar estos datos. Recargá la página.</div>;
  if (!values) return <div className="admin-page-loading">Cargando...</div>;

  const update = (key: keyof GoogleSettings, value: string) => {
    setValues((current) => current && { ...current, [key]: value });
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const handleSave = async () => {
    const analytics = normalizeAnalyticsId(values.googleAnalyticsId);
    const verification = normalizeSiteVerification(values.googleSiteVerification);
    setErrors({ googleAnalyticsId: analytics.error, googleSiteVerification: verification.error });
    if (analytics.error || verification.error) throw new Error('Revisá los campos marcados para poder guardar.');
    const next = {
      googleAnalyticsId: analytics.value,
      googleSiteVerification: verification.value,
      homeSeoTitle: values.homeSeoTitle.trim(),
      homeSeoDescription: values.homeSeoDescription.trim(),
    };
    try {
      await saveSettings(next);
    } catch {
      // Next.js hides the original message in production.
      throw new Error('No pudimos guardar los cambios. Probá de nuevo.');
    }
    setValues({ ...values, ...next });
  };

  return (
    <ConfigSectionShell title="Google" description="Medí las visitas y las ventas, y mejorá cómo aparece tu tienda en el buscador." onSave={handleSave}>
      <div className="admin-card">
        <div className="admin-card-header">
          <h2 className="admin-card-title">Google Analytics</h2>
          <a href="https://analytics.google.com" target="_blank" rel="noopener noreferrer" className="admin-link">Abrir Analytics</a>
        </div>
        <div className="admin-card-body">
          <TextField
            id="google-analytics-id"
            label="ID de medición"
            value={values.googleAnalyticsId}
            onChange={(value) => update('googleAnalyticsId', value)}
            placeholder="G-XXXXXXXXXX"
            error={errors.googleAnalyticsId}
            hint="En Analytics: Administrar → Flujos de datos → tu tienda. Dejalo vacío para no medir."
          />
          <p className="admin-field-help" style={{ marginTop: '12px' }}>
            Mide visitas, productos vistos, agregados al carrito, compras iniciadas y compras con su importe. Solo cuenta a quienes aceptan las cookies, así que vas a ver menos visitas que las reales. El panel de administración no se mide.
          </p>
          {values.googleAnalyticsId && values.hasOwnPrivacy && (
            <p className="admin-field-help" role="note" style={{ marginTop: '8px' }}>
              Escribiste tu propia política de privacidad: agregale que usás Google Analytics. El texto modelo ya lo dice.
            </p>
          )}
        </div>
      </div>

      <div className="admin-card" style={{ marginTop: '16px' }}>
        <div className="admin-card-header">
          <h2 className="admin-card-title">Google Search Console</h2>
          <a href="https://search.google.com/search-console" target="_blank" rel="noopener noreferrer" className="admin-link">Abrir Search Console</a>
        </div>
        <div className="admin-card-body">
          <TextField
            id="google-site-verification"
            label="Código de verificación"
            value={values.googleSiteVerification}
            onChange={(value) => update('googleSiteVerification', value)}
            placeholder={'<meta name="google-site-verification" content="..." />'}
            error={errors.googleSiteVerification}
            hint={`Agregá ${values.publicSiteUrl} como "Prefijo de la URL", elegí "Etiqueta HTML" y pegala acá entera. Guardá y después tocá Verificar.`}
          />
          <p className="admin-field-help" style={{ marginTop: '12px' }}>
            Cuando quede verificada, entrá en Sitemaps y enviá <strong>sitemap.xml</strong>.
          </p>
        </div>
      </div>

      <div className="admin-card" style={{ marginTop: '16px' }}>
        <div className="admin-card-header"><h2 className="admin-card-title">Tu portada en el buscador</h2></div>
        <div className="admin-card-body">
          <div className="pf-snippet" aria-label="Así se ve en Google">
            <span>{values.publicSiteUrl}</span>
            <strong>{values.homeSeoTitle}</strong>
            <p>{values.homeSeoDescription.slice(0, 160)}</p>
          </div>
          <TextField
            id="home-seo-title"
            label="Título"
            value={values.homeSeoTitle}
            onChange={(value) => update('homeSeoTitle', value)}
            hint={`${values.homeSeoTitle.length} de 60 caracteres recomendados. Empezá por lo que vendés, como lo busca la gente.`}
            style={{ marginTop: '16px' }}
          />
          <TextAreaField
            id="home-seo-description"
            label="Descripción"
            value={values.homeSeoDescription}
            onChange={(value) => update('homeSeoDescription', value)}
            hint={`${values.homeSeoDescription.length} de 160 caracteres recomendados.`}
            style={{ marginTop: '16px' }}
          />
        </div>
      </div>
    </ConfigSectionShell>
  );
}
