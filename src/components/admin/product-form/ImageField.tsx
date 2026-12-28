'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { uploadFile } from '@/lib/storage';
import { validateImageUrl } from '@/lib/image-validation';
import { ACCEPTED_TYPES, cropSquare, prepareImage, type Crop } from '@/lib/images/prepare-image';
import { MAX_IMAGES, type ProductImageData } from '@/lib/products/product-form';
import { Dialog, TextField } from './fields';

export type Upload = { key: number; name: string; file: File; error?: string };

type Props = {
  images: ProductImageData[];
  productName: string;
  uploads: Upload[];
  error?: string;
  onImages: (update: (images: ProductImageData[]) => ProductImageData[]) => void;
  onUploads: (update: (uploads: Upload[]) => Upload[]) => void;
  /** Variants keep pointing to a photo after it is cropped. */
  onReplaced: (oldUrl: string, newUrl: string) => void;
};

const NO_CROP: Crop = { zoom: 1, x: 50, y: 50 };
let nextKey = 0;

export default function ImageField({ images, productName, uploads, error, onImages, onUploads, onReplaced }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [removed, setRemoved] = useState<{ image: ProductImageData; index: number } | null>(null);
  const [url, setUrl] = useState('');
  const [message, setMessage] = useState('');
  // Original files of this visit: only those can be cropped again without losing quality.
  const [originals, setOriginals] = useState<Record<string, { file: File; warning: string | null }>>({});
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const upload = async (item: Upload) => {
    try {
      const prepared = await prepareImage(item.file);
      const { url: uploadedUrl } = await uploadFile(prepared.file, 0);
      setOriginals((current) => ({ ...current, [uploadedUrl]: { file: item.file, warning: prepared.warning } }));
      onImages((current) => [...current, { url: uploadedUrl, alt: null }]);
      onUploads((current) => current.filter((other) => other.key !== item.key));
    } catch (cause) {
      const text = cause instanceof Error ? cause.message : 'No pudimos subir la foto.';
      onUploads((current) => current.map((other) => (other.key === item.key ? { ...other, error: text } : other)));
    }
  };

  const addFiles = async (files: File[]) => {
    const free = Math.max(0, MAX_IMAGES - images.length - uploads.length);
    setMessage(files.length > free ? `Podés cargar hasta ${MAX_IMAGES} fotos: ${files.length - free} quedaron afuera.` : '');
    const items = files.slice(0, free).map((file) => ({ key: nextKey++, name: file.name, file }));
    onUploads((current) => [...current, ...items]);
    // One at a time keeps the order in which they were chosen.
    for (const item of items) await upload(item);
  };

  const retry = (item: Upload) => {
    onUploads((current) => current.map((other) => (other.key === item.key ? { ...other, error: undefined } : other)));
    void upload(item);
  };

  const addUrl = () => {
    const value = url.trim();
    const validation = validateImageUrl(value);
    if (!validation.valid) return setMessage(validation.reason ?? 'Dirección no permitida.');
    if (images.some((image) => image.url === value)) return setMessage('Esa foto ya está cargada.');
    if (images.length >= MAX_IMAGES) return setMessage(`Podés cargar hasta ${MAX_IMAGES} fotos.`);
    onImages((current) => [...current, { url: value, alt: null }]);
    setUrl('');
    setMessage('');
  };

  const move = (from: number, to: number) => onImages((current) => arrayMove(current, from, to));
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    move(images.findIndex((image) => image.url === active.id), images.findIndex((image) => image.url === over.id));
  };
  const remove = (index: number) => {
    setRemoved({ image: images[index], index });
    onImages((current) => current.filter((_, position) => position !== index));
  };
  const undoRemove = () => {
    if (!removed) return;
    onImages((current) => current.toSpliced(removed.index, 0, removed.image));
    setRemoved(null);
  };
  const edited = images.find((image) => image.url === editing);

  return (
    <section className="admin-card" aria-labelledby="pf-photos">
      <h2 id="pf-photos" className="admin-card-title">Fotos</h2>

      {images.length > 0 && (
        <DndContext id="product-photos" sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={images.map((image) => image.url)} strategy={rectSortingStrategy}>
            <ol className="pf-photos">
              {images.map((image, index) => (
                <Photo key={image.url} image={image} index={index} total={images.length} productName={productName}
                  warning={originals[image.url]?.warning ?? null}
                  onMove={(to) => move(index, to)} onEdit={() => setEditing(image.url)} onRemove={() => remove(index)} />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}

      {uploads.length > 0 && (
        <ul className="pf-uploads" aria-live="polite">
          {uploads.map((item) => (
            <li key={item.key} className={item.error ? 'pf-upload--error' : undefined}>
              {!item.error && <span className="pf-spinner" aria-hidden="true" />}
              <span><strong>{item.name}</strong> {item.error ?? 'Subiendo…'}</span>
              {item.error && (
                <>
                  <button type="button" className="admin-ghost-action" onClick={() => retry(item)}>Reintentar</button>
                  <button type="button" className="admin-ghost-action" onClick={() => onUploads((current) => current.filter((other) => other.key !== item.key))}>Quitar</button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {removed && <p className="pf-undo" role="status">Foto quitada. <button type="button" className="admin-ghost-action" onClick={undoRemove}>Deshacer</button></p>}

      <button
        type="button"
        className={`pf-dropzone ${dragging ? 'pf-dropzone--active' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); void addFiles([...event.dataTransfer.files]); }}
      >
        <strong>{images.length > 0 ? 'Agregar más fotos' : 'Agregar fotos'}</strong>
        <span>Elegilas o arrastralas acá. Ideal: 1600 px o más, con buena luz y fondo liso.</span>
      </button>
      <input ref={inputRef} type="file" accept={ACCEPTED_TYPES.join(',')} multiple hidden data-testid="product-photos"
        onChange={(event) => { const files = [...(event.target.files ?? [])]; event.target.value = ''; void addFiles(files); }} />
      {(message || error) && <p className="admin-field-error" role="alert" data-invalid={error ? true : undefined} tabIndex={-1}>{error ?? message}</p>}

      <details className="pf-url">
        <summary>Agregar desde una dirección web</summary>
        <div className="pf-inline">
          <input type="url" className="admin-input" aria-label="Dirección de la foto" placeholder="https://dcdn-us.mitiendanube.com/…" value={url}
            onChange={(event) => setUrl(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addUrl(); } }} />
          <button type="button" className="admin-btn admin-btn-secondary" onClick={addUrl} disabled={!url.trim()}>Agregar</button>
        </div>
      </details>

      {edited && (
        <PhotoDialog image={edited} productName={productName} original={originals[edited.url]?.file} onClose={() => setEditing(null)}
          onSave={(alt, replacement) => {
            onImages((current) => current.map((image) => {
              if (image.url !== edited.url) return image;
              return replacement ? { url: replacement.url, alt } : { ...image, alt };
            }));
            if (replacement) {
              setOriginals((current) => ({ ...current, [replacement.url]: { file: originals[edited.url].file, warning: replacement.warning } }));
              onReplaced(edited.url, replacement.url);
            }
            setEditing(null);
          }} />
      )}
    </section>
  );
}

function Photo({ image, index, total, productName, warning, onMove, onEdit, onRemove }: {
  image: ProductImageData;
  index: number;
  total: number;
  productName: string;
  warning: string | null;
  onMove: (to: number) => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: image.url });
  const label = `foto ${index + 1}`;
  return (
    <li ref={setNodeRef} className="pf-photo" style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }}>
      <div className="pf-photo-image" {...attributes} {...listeners} aria-label={`Mover ${label}`}>
        <Image src={image.url} alt={image.alt || `${productName || 'Producto'}, ${label}`} fill sizes="180px" unoptimized draggable={false} />
        {index === 0 && <span className="pf-photo-main">Principal</span>}
      </div>
      {warning && <p className="pf-photo-warning">{warning}</p>}
      <div className="pf-photo-actions">
        <button type="button" onClick={() => onMove(index - 1)} disabled={index === 0} aria-label={`Mover ${label} antes`} title="Mover antes">←</button>
        <button type="button" onClick={() => onMove(index + 1)} disabled={index === total - 1} aria-label={`Mover ${label} después`} title="Mover después">→</button>
        <button type="button" onClick={onEdit} aria-label={`Editar ${label}`}>Editar</button>
        <button type="button" onClick={onRemove} aria-label={`Quitar ${label}`} title="Quitar" className="pf-photo-remove">×</button>
      </div>
    </li>
  );
}

function PhotoDialog({ image, productName, original, onClose, onSave }: {
  image: ProductImageData;
  productName: string;
  original?: File;
  onClose: () => void;
  onSave: (alt: string | null, replacement?: { url: string; warning: string | null }) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [alt, setAlt] = useState(image.alt ?? '');
  const [crop, setCrop] = useState<Crop | null>(null);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const canCrop = original && original.type !== 'image/gif';

  const startCrop = async () => {
    try {
      setBitmap(await createImageBitmap(original!, { imageOrientation: 'from-image' }));
      setCrop(NO_CROP);
    } catch {
      setError('No pudimos abrir la foto para recortarla.');
    }
  };

  useEffect(() => {
    const context = canvasRef.current?.getContext('2d');
    if (!context || !bitmap || !crop) return;
    const area = cropSquare(bitmap.width, bitmap.height, crop);
    context.clearRect(0, 0, 320, 320);
    context.drawImage(bitmap, area.x, area.y, area.size, area.size, 0, 0, 320, 320);
  }, [bitmap, crop]);

  const save = async () => {
    if (!crop || !original) return onSave(alt.trim() || null);
    setSaving(true);
    setError('');
    try {
      const prepared = await prepareImage(original, crop);
      const { url } = await uploadFile(prepared.file, 0);
      onSave(alt.trim() || null, { url, warning: prepared.warning });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No pudimos guardar el recorte.');
      setSaving(false);
    }
  };

  const slider = (label: string, field: keyof Crop, min: number, max: number, step: number) => (
    <label className="pf-slider">{label}
      <input type="range" min={min} max={max} step={step} value={crop![field]} onChange={(event) => setCrop({ ...crop!, [field]: Number(event.target.value) })} />
    </label>
  );

  return (
    <Dialog title="Editar foto" onClose={onClose}>
      <div className="pf-photo-preview">
        {crop
          ? <canvas ref={canvasRef} width={320} height={320} role="img" aria-label="Vista previa del recorte" />
          : <Image src={image.url} alt="" fill sizes="320px" unoptimized />}
      </div>
      {crop ? (
        <div className="pf-sliders">
          {slider('Zoom', 'zoom', 1, 3, 0.1)}
          {slider('Horizontal', 'x', 0, 100, 1)}
          {slider('Vertical', 'y', 0, 100, 1)}
          <button type="button" className="admin-ghost-action" onClick={() => setCrop(null)}>Volver a la foto completa</button>
        </div>
      ) : canCrop && <button type="button" className="admin-btn admin-btn-secondary admin-btn-sm" onClick={startCrop}>Recortar cuadrada</button>}
      <TextField label="Descripción de la foto" value={alt} onChange={setAlt} placeholder={productName || 'Taza blanca con capibara, vista de frente'}
        hint="La leen los buscadores y las personas que no ven la imagen. Si la dejás vacía, usamos el nombre del producto." />
      {error && <p className="admin-field-error" role="alert">{error}</p>}
      <div className="admin-confirm-actions">
        <button type="button" className="admin-btn admin-btn-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
        <button type="button" className="admin-btn admin-btn-primary" onClick={save} disabled={saving}>{saving ? 'Guardando…' : 'Listo'}</button>
      </div>
    </Dialog>
  );
}
