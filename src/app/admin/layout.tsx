import { Geist } from 'next/font/google';
import AdminLayout from '@/components/admin/AdminLayout';
import { requireStaffPage } from '@/lib/auth';
import './admin.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' });

export const metadata = {
  title: 'Admin — Tendencia Shop',
  description: 'Panel de administración de Tendencia Shop',
};

export default async function AdminRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // C4-TRACE: defense in depth using the same verified session as actions/APIs.
  const { role } = await requireStaffPage();
  return (
    <div className={geist.variable}>
      <AdminLayout role={role}>{children}</AdminLayout>
    </div>
  );
}
