'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import type { AdminNavBadge } from '@/lib/admin/navigation';
import type { AdminNotification } from '@/lib/admin/notifications';

const REFRESH_EVENT = 'admin-activity-refresh';
const SEEN_KEY = 'admin-notifications-seen';
const SEEN_EVENT = 'admin-notifications-seen';
// Each refresh wakes up the database, so an idle tab only asks from time to time.
const REFRESH_MS = 5 * 60_000;

type AdminActivity = Partial<Record<AdminNavBadge, number>> & { notifications: AdminNotification[] };

/** Call it after resolving something without leaving the page. */
export function refreshAdminActivity() {
  window.dispatchEvent(new Event(REFRESH_EVENT));
}

export function useAdminActivity(): AdminActivity {
  const pathname = usePathname();
  const [activity, setActivity] = useState<AdminActivity>({ notifications: [] });

  useEffect(() => {
    let current = true;
    const load = () => {
      if (document.visibilityState !== 'visible') return;
      fetch('/api/admin/navigation-stats')
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => { if (current && data) setActivity(data); })
        .catch(() => undefined);
    };
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    window.addEventListener(REFRESH_EVENT, load);
    document.addEventListener('visibilitychange', load);
    return () => {
      current = false;
      window.clearInterval(timer);
      window.removeEventListener(REFRESH_EVENT, load);
      document.removeEventListener('visibilitychange', load);
    };
  }, [pathname]);

  return activity;
}

function subscribeToSeen(onChange: () => void) {
  window.addEventListener(SEEN_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(SEEN_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** Date of the newest notification seen in this browser. Undefined while rendering on the server. */
export function useNotificationsSeenAt(): string | null | undefined {
  return useSyncExternalStore(subscribeToSeen, () => localStorage.getItem(SEEN_KEY), () => undefined);
}

export function markNotificationsSeen(items: { date: string }[]) {
  const newest = items[0]?.date;
  const seenAt = localStorage.getItem(SEEN_KEY);
  if (!newest || (seenAt && seenAt >= newest)) return;
  localStorage.setItem(SEEN_KEY, newest);
  window.dispatchEvent(new Event(SEEN_EVENT));
}
