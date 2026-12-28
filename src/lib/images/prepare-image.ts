/**
 * Prepares a product photo in the browser before uploading it. Resizing here
 * is required, not only faster: Vercel rejects request bodies over 4.5 MB.
 * Redrawing the photo also removes its metadata, such as the GPS location.
 */
export const MAX_SIDE = 2000;
export const MIN_RECOMMENDED_SIDE = 800;
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export type Crop = { zoom: number; x: number; y: number };

export function fitWithin(width: number, height: number, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** x and y are percentages: 0 is the left/top edge and 100 the right/bottom one. */
export function cropSquare(width: number, height: number, { zoom, x, y }: Crop) {
  const size = Math.min(width, height) / zoom;
  return { x: (width - size) * (x / 100), y: (height - size) * (y / 100), size };
}

export function checkSourceFile(file: { type: string; size: number }): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) return 'Formato no compatible. Guardala como JPG, PNG o WebP y volvé a subirla.';
  if (file.size > MAX_SOURCE_BYTES) return 'La foto supera los 25 MB. Subí una versión más liviana.';
  if (file.type === 'image/gif' && file.size > MAX_UPLOAD_BYTES) return 'El GIF supera los 4 MB. Subí una versión más liviana o una foto.';
  return null;
}

export function getSizeWarning(width: number, height: number): string | null {
  return Math.min(width, height) < MIN_RECOMMENDED_SIDE
    ? `Es chica (${width} × ${height} px) y puede verse borrosa. Ideal: 1600 px o más.`
    : null;
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

export async function prepareImage(file: File, crop?: Crop): Promise<{ file: File; warning: string | null }> {
  const problem = checkSourceFile(file);
  if (problem) throw new Error(problem);

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('No pudimos leer la foto. Puede estar dañada.');
  }
  try {
    // Redrawing would keep only the first frame of an animation.
    if (file.type === 'image/gif' && !crop) return { file, warning: getSizeWarning(bitmap.width, bitmap.height) };

    const area = crop
      ? cropSquare(bitmap.width, bitmap.height, crop)
      : { x: 0, y: 0, size: 0 };
    const sourceWidth = crop ? area.size : bitmap.width;
    const sourceHeight = crop ? area.size : bitmap.height;
    const target = fitWithin(sourceWidth, sourceHeight, MAX_SIDE);
    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Este navegador no pudo preparar la foto.');
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, area.x, area.y, sourceWidth, sourceHeight, 0, 0, target.width, target.height);

    let blob = await toBlob(canvas, 'image/webp', 0.85);
    if (blob?.type !== 'image/webp') {
      // Some browsers cannot write WebP and return a heavy PNG instead.
      context.globalCompositeOperation = 'destination-over';
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      blob = await toBlob(canvas, 'image/jpeg', 0.88);
    }
    if (!blob) throw new Error('Este navegador no pudo preparar la foto.');
    if (blob.size > MAX_UPLOAD_BYTES) throw new Error('La foto sigue siendo muy pesada. Subí una versión más liviana.');
    const extension = blob.type === 'image/webp' ? 'webp' : 'jpg';
    return {
      file: new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.${extension}`, { type: blob.type }),
      warning: getSizeWarning(Math.round(sourceWidth), Math.round(sourceHeight)),
    };
  } finally {
    bitmap.close();
  }
}
