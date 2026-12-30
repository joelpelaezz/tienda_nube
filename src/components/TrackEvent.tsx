'use client';

import { useEffect, useRef } from 'react';
import { trackItems, trackPurchase, type AnalyticsItem } from '@/lib/analytics';

export function TrackProductView({ item }: { item: AnalyticsItem }) {
  const seen = useRef('');
  useEffect(() => {
    if (seen.current === item.item_id) return;
    seen.current = item.item_id;
    trackItems('view_item', [item]);
  }, [item]);
  return null;
}

/** The buyer can reload the thank-you page: each order is sent once per browser. */
export function TrackPurchase({ order }: { order: Parameters<typeof trackPurchase>[0] }) {
  useEffect(() => {
    const key = `purchase-sent:${order.orderNumber}`;
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, 'true');
    trackPurchase(order);
  }, [order]);
  return null;
}
