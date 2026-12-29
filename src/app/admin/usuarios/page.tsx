import { asc, eq, inArray, sql } from 'drizzle-orm';
import { users, verificationTokens } from '@/drizzle/schema';
import { requirePagePermission } from '@/lib/auth';
import { db } from '@/lib/db';
import { STAFF_ROLES, normalizeRole } from '@/lib/permissions';
import TeamManager, { type TeamMember } from './TeamManager';
import './usuarios.css';

export const dynamic = 'force-dynamic';

export default async function UsersPage() {
  const { userId } = await requirePagePermission('team');
  const rows = await db
    .select({
      id: users.id, name: users.name, email: users.email, role: users.role, createdAt: users.createdAt,
      isActive: sql<boolean>`${users.password} is not null`,
      inviteExpires: verificationTokens.expires,
    })
    .from(users)
    .leftJoin(verificationTokens, eq(verificationTokens.identifier, sql`'password-reset:' || ${users.id}`))
    .where(inArray(users.role, [...STAFF_ROLES]))
    .orderBy(asc(users.createdAt), asc(users.id));

  const now = new Date();
  const members = rows.flatMap(({ inviteExpires, ...row }): TeamMember[] => {
    const role = normalizeRole(row.role);
    return role === 'customer' ? [] : [{
      ...row, role, isSelf: String(row.id) === userId,
      status: row.isActive ? 'active' : inviteExpires && inviteExpires > now ? 'invited' : 'expired',
    }];
  });

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Usuarios</h1>
          <p className="admin-page-subtitle">Quiénes entran a la administración y qué puede hacer cada uno. Los cambios se aplican en el momento.</p>
        </div>
      </div>
      <TeamManager members={members} />
    </div>
  );
}
