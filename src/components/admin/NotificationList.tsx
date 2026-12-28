import Link from 'next/link';
import { NOTIFICATION_KINDS, type AdminNotification } from '@/lib/admin/notifications';
import { formatDateTime, formatRelativeTime } from '@/lib/utils/format';
import NavIcon from './NavIcon';

export default function NotificationList({ items, seenAt, onNavigate }: {
  items: AdminNotification[];
  /** Items after this date are marked as new. Undefined marks none. */
  seenAt?: string | null;
  onNavigate?: () => void;
}) {
  return (
    <ul className="admin-notification-list">
      {items.map((item) => {
        const isNew = seenAt !== undefined && (seenAt === null || item.date > seenAt);
        return (
          <li key={item.id}>
            <Link href={item.href} className={`admin-notification ${isNew ? 'is-new' : ''}`} onClick={onNavigate}>
              <span className={`admin-notification-icon admin-notification-icon--${item.kind}`}>
                <NavIcon name={NOTIFICATION_KINDS.find((kind) => kind.value === item.kind)?.icon ?? 'bell'} size={16} />
              </span>
              <span className="admin-notification-text">
                <span className="admin-notification-title">{item.title}</span>
                <span className="admin-notification-detail">{item.detail}</span>
              </span>
              <time dateTime={item.date} title={formatDateTime(item.date)} className="admin-notification-date" suppressHydrationWarning>
                {formatRelativeTime(item.date)}
              </time>
              {isNew && <span className="admin-visually-hidden">Nueva</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
