import { requirePagePermission } from '@/lib/auth';
import { getShippingConfiguration } from './actions';
import ShippingManager from './ShippingManager';
import './envios.css';

export const dynamic = 'force-dynamic';

export default async function ShippingPage() {
  await requirePagePermission('settings');
  const { methods, rules } = await getShippingConfiguration();

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Medios de envío</h1>
          <p className="admin-page-subtitle">Las formas de recibir la compra que elige el comprador, y cuánto paga por cada una.</p>
        </div>
      </div>
      <ShippingManager methods={methods.map((method) => ({ ...method, rules: rules.filter((rule) => rule.shippingMethodId === method.id) }))} />
    </div>
  );
}
