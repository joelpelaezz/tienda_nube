import { requirePagePermission } from '@/lib/auth';
import './configuracion.css';

export default async function ConfiguracionLayout({ children }: { children: React.ReactNode }) {
  await requirePagePermission('settings');
  return <div className="config-layout-content">{children}</div>;
}
