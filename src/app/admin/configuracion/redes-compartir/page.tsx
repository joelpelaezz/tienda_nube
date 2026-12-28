'use client';

import { useEffect, useState } from 'react';
import SocialLinks from '@/components/social/SocialLinks';
import { normalizeSiteUrl } from '@/lib/site-url';
import { SOCIAL_NETWORKS, getSocialLinks, normalizeSocialUrl, type SocialNetwork, type SocialSettings } from '@/lib/social';
import { getSettings, saveSettings } from '../actions';
import ConfigSectionShell from '../components/ConfigSectionShell';
import { TextField, ToggleField } from '../components/fields';

type RedesCompartir = SocialSettings & {
  showSocialInFooter: boolean;
  publicSiteUrl: string;
  socialShareText: string;
  socialShareImageUrl: string;
};

// C4-TRACE: social profiles and share metadata section.
export default function RedesCompartirPage() {
  const [values, setValues] = useState<RedesCompartir | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof RedesCompartir, string>>>({});
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true; // A late response must not replace what was already typed.
    getSettings()
      .then((settings) => active && setValues({
        showSocialInFooter: settings.showSocialInFooter,
        instagramUrl: settings.instagramUrl,
        facebookUrl: settings.facebookUrl,
        tiktokUrl: settings.tiktokUrl,
        youtubeUrl: settings.youtubeUrl,
        twitterUrl: settings.twitterUrl,
        pinterestUrl: settings.pinterestUrl,
        publicSiteUrl: settings.publicSiteUrl,
        socialShareText: settings.socialShareText,
        socialShareImageUrl: settings.socialShareImageUrl,
      }))
      .catch(() => active && setLoadFailed(true));
    return () => { active = false; };
  }, []);

  if (loadFailed) {
    return <div className="admin-error-box" role="alert">No pudimos cargar tus redes. Recargá la página.</div>;
  }
  if (!values) {
    return <div className="admin-page-loading">Cargando...</div>;
  }

  const update = <K extends keyof RedesCompartir>(key: K, value: RedesCompartir[K]) => {
    setValues((current) => current && { ...current, [key]: value });
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  /** Shows the final link as soon as the field is left, so it can be checked before saving. */
  const cleanProfile = ({ id, key }: SocialNetwork) => {
    const { url, error } = normalizeSocialUrl(id, values[key]);
    if (error) setErrors((current) => ({ ...current, [key]: error }));
    else if (url !== values[key]) update(key, url);
  };

  const handleSave = async () => {
    const next = { ...values, publicSiteUrl: normalizeSiteUrl(values.publicSiteUrl) };
    const problems: typeof errors = {};
    for (const { id, key } of SOCIAL_NETWORKS) {
      const { url, error } = normalizeSocialUrl(id, values[key]);
      if (error) problems[key] = error;
      else next[key] = url;
    }
    if (values.publicSiteUrl.trim() && !next.publicSiteUrl) problems.publicSiteUrl = 'Escribí una dirección web, por ejemplo https://www.mitienda.com.';
    setErrors(problems);
    if (Object.keys(problems).length > 0) throw new Error('Revisá los campos marcados para poder guardar.');

    try {
      await saveSettings(next);
    } catch {
      // Next.js hides the original message in production.
      throw new Error('No pudimos guardar los cambios. Probá de nuevo.');
    }
    setValues(next);
  };

  const links = getSocialLinks(values);

  return (
    <ConfigSectionShell
      title="Redes y compartir"
      description="Tus redes sociales y cómo se ven tus productos cuando los comparten."
      onSave={handleSave}
    >
      <div className="admin-card">
        <div className="admin-card-header">
          <h2 className="admin-card-title">Redes sociales</h2>
        </div>
        <div className="admin-card-body">
          <p className="admin-field-help">Escribí tu usuario o pegá el enlace a tu perfil. Las que dejes vacías no se muestran.</p>
          <div className="config-social-grid">
            {SOCIAL_NETWORKS.map((network) => (
              <TextField
                key={network.id}
                id={`config-${network.id}`}
                label={network.label}
                value={values[network.key]}
                onChange={(value) => update(network.key, value)}
                onBlur={() => cleanProfile(network)}
                error={errors[network.key]}
                placeholder="@tu-tienda"
              />
            ))}
          </div>

          <div className="config-social-preview">
            <h3 className="admin-setting-label">Así se ven en la tienda</h3>
            {links.length > 0 ? (
              <>
                <SocialLinks links={links} className="social-icons--footer" />
                <p className="admin-field-help">Tocá cada ícono para comprobar que abre tu perfil. Aparecen en Inicio, Productos, cada producto y Contacto.</p>
              </>
            ) : <p className="admin-field-help">Todavía no cargaste ninguna: la sección “Seguinos” está oculta.</p>}
          </div>

          <ToggleField
            label="Mostrarlas también en el pie de página"
            description="El pie se ve en todas las páginas de la tienda."
            checked={values.showSocialInFooter}
            onChange={(checked) => update('showSocialInFooter', checked)}
          />
        </div>
      </div>

      <div className="admin-card" style={{ marginTop: '16px' }}>
        <div className="admin-card-header">
          <h2 className="admin-card-title">Compartir productos</h2>
        </div>
        <div className="admin-card-body">
          <TextField
            id="config-public-site-url"
            label="Dirección de tu tienda"
            value={values.publicSiteUrl}
            onChange={(value) => update('publicSiteUrl', value)}
            error={errors.publicSiteUrl}
            placeholder="https://www.mitienda.com"
            hint="Se usa para armar los enlaces que se comparten en redes."
          />
          <TextField
            id="config-share-text"
            label="Texto para compartir"
            value={values.socialShareText}
            onChange={(value) => update('socialShareText', value)}
            placeholder="Mirá este producto: {product}"
            hint="Usá {product} para insertar el nombre del producto."
            style={{ marginTop: '12px' }}
          />
          <TextField
            id="config-share-image"
            label="Imagen para compartir"
            value={values.socialShareImageUrl}
            onChange={(value) => update('socialShareImageUrl', value)}
            placeholder="https://... o /images/mi-imagen.jpg"
            hint="Si lo dejás vacío se usa la primera imagen del producto."
            style={{ marginTop: '12px' }}
          />
        </div>
      </div>
    </ConfigSectionShell>
  );
}
