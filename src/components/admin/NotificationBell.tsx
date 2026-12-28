'use client';

import { useState } from 'react';
import Link from 'next/link';
import { countUnseen, type AdminNotification } from '@/lib/admin/notifications';
import NavIcon from './NavIcon';
import NotificationList from './NotificationList';
import { markNotificationsSeen, useNotificationsSeenAt } from './use-admin-activity';
import { usePopover } from './use-popover';

export default function NotificationBell({ items }: { items: AdminNotification[] }) {
  const { open, setOpen, ref } = usePopover<HTMLDivElement>();
  const seenAt = useNotificationsSeenAt();
  // Opening marks everything as seen, so remember what was new to keep it highlighted.
  const [seenBefore, setSeenBefore] = useState<string | null>(null);
  const unseen = seenAt === undefined ? 0 : countUnseen(items, seenAt);

  const toggle = () => {
    if (!open) {
      setSeenBefore(seenAt ?? null);
      markNotificationsSeen(items);
    }
    setOpen(!open);
  };

  return (
    <div className="admin-user-menu" ref={ref}>
      <button
        type="button"
        className="admin-notification-bell"
        onClick={toggle}
        aria-expanded={open}
        aria-label={unseen > 0 ? `Notificaciones: ${unseen} ${unseen === 1 ? 'nueva' : 'nuevas'}` : 'Notificaciones'}
      >
        <NavIcon name="bell" size={20} />
        {unseen > 0 && <span className="admin-notification-count" aria-hidden="true">{unseen > 9 ? '9+' : unseen}</span>}
      </button>
      {open && (
        <div className="admin-user-menu-panel admin-notification-panel">
          <div className="admin-notification-panel-header">
            <strong>Notificaciones</strong>
            <Link href="/admin/notificaciones" className="admin-link" onClick={() => setOpen(false)}>Ver todas</Link>
          </div>
          {items.length === 0
            ? <p className="admin-notification-empty">Estás al día. Los pedidos, mensajes y faltantes de stock van a aparecer acá.</p>
            : <NotificationList items={items.slice(0, 8)} seenAt={seenBefore} onNavigate={() => setOpen(false)} />}
        </div>
      )}
    </div>
  );
}
