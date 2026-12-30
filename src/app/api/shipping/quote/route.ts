import { NextRequest, NextResponse } from 'next/server';
import { getDelivery, getProductsToDeliver, isValidPostalCode, normalizePostalCode } from '@/lib/shipping';
import { parsePositiveId } from '@/lib/payment-security';

export const dynamic = 'force-dynamic';

/** Without a postal code it only tells how the store delivers and where to pick up. */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const postalCode = typeof body.postalCode === 'string' ? normalizePostalCode(body.postalCode) : '';
    const subtotal = Number(body.subtotal);

    if (postalCode && !isValidPostalCode(postalCode)) {
      return NextResponse.json({ error: 'Ingresá un código postal válido.' }, { status: 400 });
    }
    if (!Number.isFinite(subtotal) || subtotal < 0) {
      return NextResponse.json({ error: 'El subtotal no es válido.' }, { status: 400 });
    }

    const ids: unknown[] = Array.isArray(body.productIds) ? body.productIds.slice(0, 200) : [];
    const productIds = [...new Set(ids.flatMap((id) => parsePositiveId(id) ?? []))];
    const products = productIds.length > 0 ? await getProductsToDeliver(productIds) : [{ productType: 'physical', hasFreeShipping: false }];

    return NextResponse.json({ postalCode, ...await getDelivery({ products, postalCode, subtotal }) });
  } catch (error) {
    console.error('[POST /api/shipping/quote]', error);
    return NextResponse.json({ error: 'No pudimos calcular el envío.' }, { status: 500 });
  }
}
