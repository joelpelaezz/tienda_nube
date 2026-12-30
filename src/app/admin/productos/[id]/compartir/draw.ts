import { SOCIAL_FORMATS, containRect, coverRect, wrapLines, type SocialFormat, type SocialProduct } from '@/lib/products/social-post';

const NAVY = '#02285B';
const PAPER = '#F5F4F0';
const MARGIN = 72;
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

function drawPhoto(ctx: CanvasRenderingContext2D, photo: HTMLImageElement, width: number, height: number) {
  const { naturalWidth, naturalHeight } = photo;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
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
    const back = coverRect(naturalWidth, naturalHeight, width, height);
    ctx.drawImage(tiny, back.x, back.y, back.width, back.height);
  }
  const front = containRect(naturalWidth, naturalHeight, width, height);
  // It stands on the panel: products are often cut at the bottom of the photo.
  ctx.drawImage(photo, front.x, height - front.height, front.width, front.height);
  ctx.restore();
}

/** Price tag with its punched hole, over the edge of the photo. */
function drawTag(ctx: CanvasRenderingContext2D, label: string, before: string | null, y: number) {
  let size = 92;
  ctx.font = font(800, size);
  while (ctx.measureText(label).width > 620) ctx.font = font(800, --size);
  const labelWidth = ctx.measureText(label).width;
  ctx.font = font(600, 40);
  const beforeWidth = before ? ctx.measureText(before).width + 28 : 0;
  const height = 156;
  const point = 64;
  const width = point + 56 + labelWidth + beforeWidth + 48;

  ctx.save();
  ctx.translate(MARGIN - 12, y);
  ctx.rotate(-0.035);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(point, -height / 2);
  ctx.lineTo(width, -height / 2);
  ctx.lineTo(width, height / 2);
  ctx.lineTo(point, height / 2);
  ctx.closePath();
  ctx.arc(point, 0, 13, 0, Math.PI * 2);
  ctx.fillStyle = PAPER;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;
  ctx.fill('evenodd');
  ctx.shadowColor = 'transparent';

  ctx.textBaseline = 'middle';
  ctx.fillStyle = NAVY;
  ctx.font = font(800, size);
  ctx.fillText(label, point + 44, 4);
  if (before) {
    const x = point + 44 + labelWidth + 28;
    ctx.font = font(600, 40);
    ctx.globalAlpha = 0.7;
    ctx.fillText(before, x, 6);
    ctx.fillRect(x - 4, 3, beforeWidth - 20, 4);
  }
  ctx.restore();
}

export async function drawSocialImage(
  canvas: HTMLCanvasElement,
  { format, photo, product, showPrice, isCurrent }: { format: SocialFormat; photo: string; product: SocialProduct; showPrice: boolean; isCurrent: () => boolean },
): Promise<Blob | null> {
  const [image] = await Promise.all([
    loadPhoto(photo),
    ...[600, 700, 800].map((weight) => document.fonts.load(font(weight, 40)).catch(() => undefined)),
  ]);
  if (!isCurrent()) return null;

  const { width, height, photoHeight } = SOCIAL_FORMATS[format];
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, width, height);
  drawPhoto(ctx, image, width, photoHeight);

  const price = showPrice ? product.price : null;
  if (price) drawTag(ctx, price.label, price.before, photoHeight);

  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'alphabetic';
  const nameSize = format === 'story' ? 66 : 54;
  ctx.font = font(700, nameSize);
  let y = photoHeight + (price ? 100 : 48) + nameSize;
  for (const line of wrapLines(product.name, width - MARGIN * 2, 2, (text) => ctx.measureText(text).width)) {
    ctx.fillText(line, MARGIN, y);
    y += nameSize * 1.2;
  }
  ctx.font = font(600, 36);
  const detail = price?.transfer ? `${price.transfer} por transferencia` : showPrice && !product.price ? 'Consultanos el precio' : null;
  if (detail) {
    ctx.fillText(detail, MARGIN, y + 4);
    y += 58;
  }
  ctx.globalAlpha = 0.8;
  ctx.fillText(product.site, MARGIN, format === 'story' ? y + 20 : height - 44);
  ctx.globalAlpha = 1;

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
}
