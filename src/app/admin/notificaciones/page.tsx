import Link from 'next/link';
import NotificationList from '@/components/admin/NotificationList';
import { NOTIFICATION_KINDS } from '@/lib/admin/notifications';
import { getNotifications, NOTIFICATIONS_PER_KIND, PAYMENT_ISSUE_DAYS } from '@/lib/admin/notifications-data';
import { requireStaffPage } from '@/lib/auth';
import { can } from '@/lib/permissions';
import MarkSeen from './MarkSeen';

export const dynamic = 'force-dynamic';

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { role } = await requireStaffPage();
  const { tipo } = await searchParams;
  const kinds = NOTIFICATION_KINDS.filter(({ permission }) => can(role, permission));
  const kind = kinds.find((candidate) => candidate.value === tipo)?.value;
  const all = await getNotifications(role);
  const items = kind ? all.filter((item) => item.kind === kind) : all;
  const tabs = [
    { label: 'Todas', value: undefined, count: all.length },
    ...kinds.map(({ label, value }) => ({ label, value, count: all.filter((item) => item.kind === value).length })),
  ];

  return (
    <div>
      <MarkSeen newest={all[0]?.date ?? null} />
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Notificaciones</h1>
          <p className="admin-page-subtitle">Lo que espera algo de vos. Cada aviso se va cuando lo resolvés; los pagos para revisar quedan {PAYMENT_ISSUE_DAYS} días.</p>
        </div>
      </div>

      <nav className="admin-status-tabs" aria-label="Filtrar notificaciones">
        {tabs.map((tab) => (
          <Link
            key={tab.label}
            href={tab.value ? `/admin/notificaciones?tipo=${tab.value}` : '/admin/notificaciones'}
            className={`admin-status-tab ${tab.value === kind ? 'admin-status-tab-active' : ''}`}
            aria-current={tab.value === kind ? 'true' : undefined}
          >
            <span>{tab.label}</span>
            <span className="admin-status-badge">{tab.count}</span>
          </Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <div className="admin-empty-state">
          <h2 className="admin-empty-state-title">Estás al día</h2>
          <p className="admin-empty-state-text">
            {kind ? 'No hay nada pendiente de este tipo.' : 'Cuando haya algo para hacer, lo vas a ver acá.'}
          </p>
        </div>
      ) : (
        <div className="admin-table-container"><NotificationList items={items} /></div>
      )}
      {tabs.some((tab) => tab.value && tab.count >= NOTIFICATIONS_PER_KIND) && (
        <p className="admin-hint">Mostramos hasta {NOTIFICATIONS_PER_KIND} avisos de cada tipo, los más nuevos primero.</p>
      )}
    </div>
  );
}
