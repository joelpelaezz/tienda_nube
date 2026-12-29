import { getPaymentMethods, type PaymentMethodRow, type StoreSettings } from '@/app/admin/configuracion/actions';
import { hasBankDetails } from './bank-transfer';
import { isMercadoPagoConfigured } from './mercadopago';

/** Active methods. Those that cannot be paid yet (no bank details, no Mercado Pago keys) are not offered. */
export async function getStorePaymentMethods(settings: StoreSettings): Promise<PaymentMethodRow[]> {
  const methods = await getPaymentMethods();
  return methods.filter((method) => method.isActive && (method.id !== 'transferencia' || hasBankDetails(settings))
    && (method.id !== 'mercadopago' || isMercadoPagoConfigured()));
}
