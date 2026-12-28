import { getPaymentMethods, type PaymentMethodRow, type StoreSettings } from '@/app/admin/configuracion/actions';
import { hasBankDetails } from './bank-transfer';

/** Active methods. A transfer without bank details cannot be paid, so the store does not offer it. */
export async function getStorePaymentMethods(settings: StoreSettings): Promise<PaymentMethodRow[]> {
  const methods = await getPaymentMethods();
  return methods.filter((method) => method.isActive && (method.id !== 'transferencia' || hasBankDetails(settings)));
}
