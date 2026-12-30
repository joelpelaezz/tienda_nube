'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Image from 'next/image';
import NavIcon from '@/components/admin/NavIcon';
import { SHARE_NETWORKS, SOCIAL_FORMATS, buildSocialText, getLinkHelp, getShareClipboard, type ShareNetwork, type SocialFormat, type SocialProduct } from '@/lib/products/social-post';
import { drawSocialImage } from './draw';

const subscribe = () => () => {};
const canShareImages = () => {
  try {
    return Boolean(navigator.canShare?.({ files: [new File([''], 'foto.jpg', { type: 'image/jpeg' })] }));
  } catch {
    return false;
  }
};

const copy = (text: string) => (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error('clipboard')));

export default function ShareKit({ slug, photos, product }: { slug: string; photos: string[]; product: SocialProduct }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const linkRef = useRef<HTMLInputElement>(null);
  const canShare = useSyncExternalStore(subscribe, canShareImages, () => false);
  const [network, setNetwork] = useState<ShareNetwork>('instagram');
  const [chosenFormat, setChosenFormat] = useState<SocialFormat>('post');
  const [photo, setPhoto] = useState(photos[0]);
  const [showPrice, setShowPrice] = useState(true);
  const [edits, setEdits] = useState<Partial<Record<ShareNetwork, string>>>({});
  const [result, setResult] = useState<{ key: string; blob: Blob | null } | null>(null);
  const [message, setMessage] = useState('');

  const formats: readonly SocialFormat[] = SHARE_NETWORKS[network].formats;
  const format = formats.includes(chosenFormat) ? chosenFormat : formats[0];
  const suggested = useMemo(() => buildSocialText(network, product, showPrice), [network, product, showPrice]);
  const text = edits[network] ?? suggested;
  const key = `${format}|${showPrice}|${photo}`;
  const image = result?.key === key ? result.blob : null;
  const failed = result?.key === key && !result.blob;
  const { width, height } = SOCIAL_FORMATS[format];

  useEffect(() => {
    let current = true;
    drawSocialImage(canvasRef.current!, { format, photo, product, showPrice, isCurrent: () => current })
      .catch(() => null)
      .then((blob) => { if (current) setResult({ key, blob }); });
    return () => { current = false; };
  }, [format, photo, product, showPrice, key]);

  const fileName = `${slug}-${format === 'story' ? 'historia' : 'publicacion'}.jpg`;

  const copyFrom = (value: string, field: HTMLInputElement | HTMLTextAreaElement | null, done: string) => copy(value).then(
    () => setMessage(done),
    () => { field?.select(); setMessage('No pudimos copiarlo: quedó seleccionado para que lo copies vos.'); },
  );

  const share = async () => {
    if (!image) return;
    setMessage('');
    // Instagram and TikTok drop the text that comes with a photo, so it also goes to the clipboard.
    const clipboard = getShareClipboard(network, format, text, product.url);
    const copied = copy(clipboard.value).then(() => true, () => false);
    try {
      await navigator.share({ files: [new File([image], fileName, { type: 'image/jpeg' })], text });
      if (await copied) setMessage(clipboard.isLink ? 'También copiamos el enlace: pegalo en el sticker Enlace.' : 'También copiamos el texto: si no aparece en la publicación, pegalo.');
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setMessage('No pudimos abrir el menú para compartir. Descargá la imagen y subila desde la red.');
    }
  };

  const download = () => {
    if (!image) return;
    const url = URL.createObjectURL(image);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setMessage('Imagen descargada.');
  };

  return (
    <div className="share-grid">
      <section className="admin-card share-preview" aria-label="Vista previa">
        <canvas ref={canvasRef} width={width} height={height} role="img"
          aria-label={`Imagen para ${SHARE_NETWORKS[network].label}: ${product.name}${showPrice && product.price ? `, ${product.price.label}` : ''}`} />
        {failed && <p className="share-warning" role="alert">No pudimos abrir esa foto. Probá con otra.</p>}
      </section>

      <div className="share-options">
        <section className="admin-card">
          <fieldset className="share-field">
            <legend>Red</legend>
            <div className="share-choices">
              {(Object.keys(SHARE_NETWORKS) as ShareNetwork[]).map((id) => (
                <label key={id}><input type="radio" name="network" checked={network === id} onChange={() => { setNetwork(id); setMessage(''); }} /><span>{SHARE_NETWORKS[id].label}</span></label>
              ))}
            </div>
          </fieldset>
          <fieldset className="share-field">
            <legend>Formato</legend>
            <div className="share-choices">
              {formats.map((id) => (
                <label key={id}><input type="radio" name="format" checked={format === id} onChange={() => setChosenFormat(id)} /><span>{network === 'tiktok' ? 'Foto vertical' : SOCIAL_FORMATS[id].label}</span></label>
              ))}
            </div>
          </fieldset>
          {photos.length > 1 && (
            <fieldset className="share-field">
              <legend>Foto</legend>
              <div className="share-photos">
                {photos.map((url, index) => (
                  <label key={url}>
                    <input type="radio" name="photo" checked={photo === url} onChange={() => setPhoto(url)} aria-label={`Foto ${index + 1}`} />
                    <Image src={url} alt="" width={64} height={64} />
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <label className="admin-checkbox-label">
            <input type="checkbox" checked={showPrice} onChange={(event) => setShowPrice(event.target.checked)} />
            <span>Mostrar el precio</span>
          </label>
        </section>

        <section className="admin-card">
          <label className="share-label" htmlFor="share-text">Texto</label>
          <textarea id="share-text" ref={textRef} className="admin-input share-text" rows={12} value={text}
            onChange={(event) => { const { value } = event.target; setEdits((all) => ({ ...all, [network]: value })); }} />
          {edits[network] !== undefined && edits[network] !== suggested && (
            <button type="button" className="admin-btn admin-btn-ghost admin-btn-sm" onClick={() => setEdits((all) => ({ ...all, [network]: undefined }))}>Volver al texto sugerido</button>
          )}
          <div className="share-actions">
            {canShare && <button type="button" className="admin-btn admin-btn-primary" onClick={share} disabled={!image}><NavIcon name="send" size={16} /> Compartir</button>}
            <button type="button" className={`admin-btn ${canShare ? 'admin-btn-secondary' : 'admin-btn-primary'}`} onClick={download} disabled={!image}>Descargar imagen</button>
            <button type="button" className="admin-btn admin-btn-secondary" onClick={() => copyFrom(text, textRef.current, 'Texto copiado.')}>Copiar texto</button>
          </div>
          <p className="admin-field-help">
            {canShare
              ? `Tocá Compartir y elegí ${SHARE_NETWORKS[network].label}. Revisá todo antes de publicar.`
              : 'Descargá la imagen y copiá el texto. Desde el celular, esta misma pantalla abre las redes directamente.'}
          </p>
        </section>

        <p className="share-message" role="status">{message}</p>

        <section className="admin-card">
          <label className="share-label" htmlFor="share-link">Enlace al producto</label>
          <input id="share-link" ref={linkRef} className="admin-input share-link" readOnly value={product.url} onFocus={(event) => event.target.select()} />
          <p className="admin-field-help">{getLinkHelp(network, format)}</p>
          <div className="share-actions">
            <button type="button" className="admin-btn admin-btn-secondary" onClick={() => copyFrom(product.url, linkRef.current, 'Enlace copiado.')}>Copiar enlace</button>
            {network === 'facebook' && format === 'post' && (
              <a className="admin-btn admin-btn-secondary" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(product.url)}`} target="_blank" rel="noopener noreferrer">Publicar el enlace en Facebook</a>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
