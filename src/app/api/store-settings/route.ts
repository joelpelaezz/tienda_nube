import { NextResponse } from 'next/server';
import { getSettings } from '@/app/admin/configuracion/actions';
import { getStorePaymentMethods } from '@/lib/store-payments';
import { getPublicShippingMethods } from '@/lib/public-shipping';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // C4-TRACE: bank details are only given to the buyer of a transfer order, never on this public route.
    // The legal texts are long and only their own pages use them.
    const { bankTransferHolder, bankTransferAlias, bankTransferCbu, legalTermsText, legalPrivacyText, ...settings } = await getSettings();
    const [paymentMethods, shippingMethods] = await Promise.all([
      getStorePaymentMethods({ ...settings, bankTransferHolder, bankTransferAlias, bankTransferCbu, legalTermsText, legalPrivacyText }),
      getPublicShippingMethods(),
    ]);
    return NextResponse.json({
      ...settings,
      paymentMethods: paymentMethods
        .map(({ id, name, type, logoUrl, discountPercent, position }) => ({
          id, name, type, logoUrl, discountPercent, position,
        })),
      shippingMethods,
    });
  } catch {
    return NextResponse.json(
      {
        paymentMpEnabled: false,
        paymentWhatsappEnabled: false,
        paymentMethods: [],
        shippingMethods: [],
        whatsappNumber: '',
      },
      { status: 500 }
    );
  }
}
