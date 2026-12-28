'use client';

import { usePathname } from 'next/navigation';

/** Hides customer-facing overlays (cookies, WhatsApp, quick shop) in the back office. */
export default function StorefrontOnly({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return null;
  return <>{children}</>;
}
