import { redirect } from 'next/navigation';
import { getAdminHome } from '@/lib/admin/navigation';
import { requireStaffPage } from '@/lib/auth';

export default async function AdminPage() {
  redirect(getAdminHome((await requireStaffPage()).role));
}
