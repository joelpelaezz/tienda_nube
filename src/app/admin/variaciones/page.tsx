import { getManagedVariantTypes } from './actions';
import VariantManager from './VariantManager';
import { requirePagePermission } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function VariacionesPage() {
  await requirePagePermission('catalog');
  const variantTypes = await getManagedVariantTypes();
  return <VariantManager initialTypes={variantTypes} />;
}
