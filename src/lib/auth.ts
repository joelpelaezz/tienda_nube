import 'server-only';
import { auth } from '@/auth';
import { NextResponse } from 'next/server';
import { redirect } from 'next/navigation';
import { getAdminHome } from '@/lib/admin/navigation';
import { can, isStaffRole, normalizeRole, type Permission, type Role, type StaffRole } from '@/lib/permissions';

/**
 * C4-TRACE: centralized guards reused by every admin page, privileged server action and admin API.
 * Each one names the permission it needs; `src/lib/permissions.ts` says which roles have it.
 */

export type CurrentSession = { userId: string; role: Role };
export type StaffSession = { userId: string; role: StaffRole };

export class AdminAuthError extends Error {
  readonly status: number;
  readonly reason: 'unauthenticated' | 'forbidden';
  constructor(reason: 'unauthenticated' | 'forbidden') {
    super(reason === 'unauthenticated' ? 'Debes iniciar sesión' : 'No tenés permiso para hacer esto');
    this.name = 'AdminAuthError';
    this.reason = reason;
    this.status = reason === 'unauthenticated' ? 401 : 403;
  }
}

export async function getCurrentSession(): Promise<CurrentSession | null> {
  const session = await auth();
  const user = session?.user as { id?: string | number; role?: string } | undefined;
  if (!session || !user?.id) return null;
  return { userId: String(user.id), role: normalizeRole(user.role) };
}

const isStaff = (session: CurrentSession): session is StaffSession => isStaffRole(session.role);

async function authorize(allowed: (role: StaffRole) => boolean): Promise<StaffSession> {
  const current = await getCurrentSession();
  if (!current) throw new AdminAuthError('unauthenticated');
  if (!isStaff(current) || !allowed(current.role)) throw new AdminAuthError('forbidden');
  return current;
}

/** Server actions: throws AdminAuthError on failure. */
export const requirePermission = (permission: Permission) => authorize((role) => can(role, permission));

/** Admin pages open to the whole team: sends anonymous users to login and customers to the store. */
export async function requireStaffPage(): Promise<StaffSession> {
  const current = await getCurrentSession();
  if (!current) redirect('/ingresar?callbackUrl=/admin');
  if (!isStaff(current)) redirect('/');
  return current;
}

/**
 * Admin pages. C4-TRACE: every page needs its own call before reading data, because Next.js
 * does not render the layout again when moving between sections.
 */
export async function requirePagePermission(permission: Permission): Promise<StaffSession> {
  const current = await requireStaffPage();
  if (!can(current.role, permission)) redirect(getAdminHome(current.role));
  return current;
}

type ApiAuthorization = { ok: true; session: StaffSession } | { ok: false; response: NextResponse };

async function authorizeRequest(allowed: (role: StaffRole) => boolean): Promise<ApiAuthorization> {
  try {
    return { ok: true, session: await authorize(allowed) };
  } catch (error) {
    if (!(error instanceof AdminAuthError)) throw error;
    return { ok: false, response: NextResponse.json({ error: error.reason }, { status: error.status }) };
  }
}

/** API routes: returns the session when the role has any of the permissions, otherwise a response. */
export const assertPermission = (...permissions: Permission[]) => authorizeRequest((role) => permissions.some((permission) => can(role, permission)));

/** API routes open to the whole team. The handler must filter what each role can see. */
export const assertStaffRequest = () => authorizeRequest(() => true);
