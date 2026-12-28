'use client';

import { useEffect } from 'react';
import { markNotificationsSeen } from '@/components/admin/use-admin-activity';

export default function MarkSeen({ newest }: { newest: string | null }) {
  useEffect(() => { if (newest) markNotificationsSeen([{ date: newest }]); }, [newest]);
  return null;
}
