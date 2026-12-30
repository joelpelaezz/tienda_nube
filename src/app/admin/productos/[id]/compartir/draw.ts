import { STORE_LOGO_URL } from '@/lib/brand';
import { SOCIAL_FORMATS, containRect, coverRect, wrapLines, type SocialFormat, type SocialProduct } from '@/lib/products/social-post';

const BADGE = '#043E8C';
const KEY_TOP = '#4872AA';
const KEY_BOTTOM = '#1E5197';
const KEY_EDGE = '#03285A';
const CARD = '#F7F7F7';
const TEXT = '#5A5D55';
const MUTED = '#6F6F6F';
const TRANSFER = '#2B4F87';
const MARGIN = 64;
const RADIUS = 96;
const font = (weight: number, size: number) => `${weight} ${size}px Montserrat, sans-serif`;

/** Goes through the image optimizer: same origin, so the browser lets the canvas be exported. */
function loadPhoto(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('photo'));
    image.src = `/_next/image?url=${encodeURIComponent(url)}&w=1080&q=75`;
  });
}

function drawPhoto(ctx: CanvasRenderingContext2D, photo: HTMLImageElement, width: number, top: number, bottom: number) {
  const { naturalWidth, naturalHeight } = photo;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, bottom);
  ctx.clip();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, bottom);
  // Blurred copy behind, so photos of any shape fill the area. Safari has no canvas blur: scaling a tiny copy does the same.
  const tiny = document.createElement('canvas');
  tiny.width = tiny.height = 24;
  const tinyCtx = tiny.getContext('2d', { willReadFrequently: true })!;
  tinyCtx.fillStyle = '#FFFFFF';
  tinyCtx.fillRect(0, 0, 24, 24);
  tinyCtx.drawImage(photo, 0, 0, 24, 24);
  // Studio photos already have a white background: plain white continues it without a visible edge.
  const isWhite = [[0, 0], [23, 0]].every(([x, y]) => tinyCtx.getImageData(x, y, 1, 1).data.slice(0, 3).every((value) => value > 235));
  ctx.imageSmoothingQuality = 'high';
  if (!isWhite) {
    const back = coverRect(naturalWidth, naturalHeight, width, bottom);
    ctx.drawImage(tiny, back.x, back.y, back.width, back.height);
  }
  const front = containRect(naturalWidth, naturalHeight, width, bottom - top);
  // It stands on the panel: products are often cut at the bottom of the photo.
  const y = bottom - front.height;
  if (isWhite && front.x > 0) {
    // A studio background often fades to gray: its edge continues to the side, unless the product touches it.
    const isBackground = (column: number) => Array.from({ length: 24 }, (_, row) => tinyCtx.getImageData(column, row, 1, 1).data)
      .every(([r, g, b]) => Math.min(r, g, b) > 170 && Math.max(r, g, b) - Math.min(r, g, b) < 14);
    if (isBackground(0)) ctx.drawImage(photo, 0, 0, 1, naturalHeight, 0, y, front.x + 1, front.height);
    if (isBackground(23)) ctx.drawImage(photo, naturalWidth - 1, 0, 1, naturalHeight, front.x + front.width - 1, y, front.x + 1, front.height);
  }
  ctx.drawImage(photo, front.x, y, front.width, front.height);
  ctx.restore();
}

type Line = { text: string; size: number; weight: number; color: string; spacing?: number; gap: number };

/** Same badge as the store's card. */
function drawOfferBadge(ctx: CanvasRenderingContext2D, x: number, y: number) {
  drawDisk(ctx, x, y, BADGE);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = font(400, 36);
  setSpacing(ctx, 0);
  ctx.fillText('OFERTA', x, y + 12);
  setSpacing(ctx, 0);
}

function drawDisk(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.2)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 7;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLogo(ctx: CanvasRenderingContext2D, logo: HTMLImageElement, x: number, y: number) {
  drawDisk(ctx, x, y, '#FFFFFF');
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, RADIUS, 0, Math.PI * 2);
  ctx.clip();
  // The file has empty space around the round logo.
  const height = RADIUS * 2.2;
  const width = height * (logo.naturalWidth / logo.naturalHeight);
  ctx.drawImage(logo, x - width / 2, y - height / 2, width, height);
  ctx.restore();
}

/** Older Safari versions ignore it, which only looks a bit tighter. */
function setSpacing(ctx: CanvasRenderingContext2D, pixels: number) {
  ctx.letterSpacing = `${pixels}px`;
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, maxWidth: number) {
  ctx.font = font(weight, size);
  while (size > 20 && ctx.measureText(text).width > maxWidth) ctx.font = font(weight, --size);
}

function drawLines(ctx: CanvasRenderingContext2D, lines: Line[], center: number, top: number, bottom: number, maxWidth: number) {
  const total = lines.reduce((sum, { size, gap }) => sum + size + gap, 0);
  let y = top + Math.max(0, (bottom - top - total) / 2);
  for (const { text, size, weight, color, spacing = 0, gap } of lines) {
    y += size + gap;
    setSpacing(ctx, spacing);
    fitFont(ctx, text, weight, size, maxWidth);
    ctx.fillStyle = color;
    ctx.fillText(text, center, y);
  }
  setSpacing(ctx, 0);
}

/** Crossed out price and discount, together and centered. */
function drawBefore(ctx: CanvasRenderingContext2D, before: string, discount: number | null, center: number, y: number) {
  ctx.font = font(400, 44);
  const beforeWidth = ctx.measureText(before).width;
  const label = discount ? `${discount}% OFF` : '';
  ctx.font = font(400, 36);
  const labelWidth = label ? ctx.measureText(label).width + 18 : 0;
  const x = center - (beforeWidth + labelWidth) / 2;
  ctx.textAlign = 'left';
  ctx.fillStyle = MUTED;
  ctx.fillText(label, x + beforeWidth + 18, y);
  ctx.font = font(400, 44);
  ctx.fillText(before, x, y);
  ctx.fillRect(x - 3, y - 17, beforeWidth + 6, 3);
  ctx.textAlign = 'center';
}

/** The picture repeats the store's product card. */
export async function drawSocialImage(
  canvas: HTMLCanvasElement,
  { format, photo, product, showPrice, isCurrent }: { format: SocialFormat; photo: string; product: SocialProduct; showPrice: boolean; isCurrent: () => boolean },
): Promise<Blob | null> {
  const [image, logo] = await Promise.all([
    loadPhoto(photo),
    loadPhoto(STORE_LOGO_URL).catch(() => null),
    ...[400, 500, 700].map((weight) => document.fonts.load(font(weight, 40)).catch(() => undefined)),
  ]);
  if (!isCurrent()) return null;

  const { width, height, photoTop, photoBottom, buttonTop } = SOCIAL_FORMATS[format];
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const center = width / 2;
  const textWidth = width - MARGIN * 2;
  ctx.fillStyle = CARD;
  ctx.fillRect(0, 0, width, height);
  drawPhoto(ctx, image, width, photoTop, photoBottom);

  // Slanted edge of the card.
  ctx.fillStyle = CARD;
  ctx.beginPath();
  ctx.moveTo(0, photoBottom + 1);
  ctx.lineTo(width, photoBottom - 90);
  ctx.lineTo(width, photoBottom + 1);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const price = showPrice ? product.price : null;
  const badgeY = photoTop + RADIUS + 36;
  if (price?.before) drawOfferBadge(ctx, RADIUS + 36, badgeY);
  if (logo) drawLogo(ctx, logo, width - RADIUS - 36, badgeY);

  ctx.font = font(700, 46);
  setSpacing(ctx, 4);
  const lines: Line[] = wrapLines(product.name.toUpperCase(), textWidth, 2, (text) => ctx.measureText(text).width)
    .map((text) => ({ text, size: 46, weight: 700, color: TEXT, spacing: 4, gap: 12 }));
  const beforeIndex = lines.length;
  if (price) {
    lines.push({ text: price.label, size: 78, weight: 400, color: TEXT, spacing: 5, gap: price.before ? 88 : 30 });
    if (price.transfer) {
      lines.push({ text: price.transfer, size: 52, weight: 400, color: TRANSFER, spacing: 4, gap: 22 });
      lines.push({ text: 'CON TRANSFERENCIA O DEPÓSITO', size: 34, weight: 400, color: TRANSFER, gap: 14 });
    }
  } else if (showPrice) {
    lines.push({ text: 'Consultanos el precio', size: 54, weight: 500, color: TEXT, gap: 30 });
  }
  const top = photoBottom + 10;
  const bottom = buttonTop - 34;
  drawLines(ctx, lines, center, top, bottom, textWidth);
  if (price?.before) {
    const total = lines.reduce((sum, { size, gap }) => sum + size + gap, 0);
    const nameHeight = lines.slice(0, beforeIndex).reduce((sum, { size, gap }) => sum + size + gap, 0);
    drawBefore(ctx, price.before, price.discount, center, top + Math.max(0, (bottom - top - total) / 2) + nameHeight + 66);
  }

  // The picture cannot be tapped, so the button of the card says where to buy instead of "add to cart".
  ctx.fillStyle = KEY_EDGE;
  ctx.beginPath();
  ctx.roundRect(40, buttonTop, width - 80, 112, 14);
  ctx.fill();
  const face = ctx.createLinearGradient(0, buttonTop, 0, buttonTop + 98);
  face.addColorStop(0, KEY_TOP);
  face.addColorStop(1, KEY_BOTTOM);
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.roundRect(40, buttonTop, width - 80, 98, [14, 14, 0, 0]);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  setSpacing(ctx, 5);
  const buttonText = `COMPRALO EN ${product.site.toUpperCase()}`;
  fitFont(ctx, buttonText, 500, 38, width - 160);
  ctx.fillText(buttonText, center, buttonTop + 63);
  setSpacing(ctx, 0);

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
}
