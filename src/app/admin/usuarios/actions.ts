'use server';

import { asc, eq, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { getSettings } from '@/app/admin/configuracion/actions';
import { users, verificationTokens } from '@/drizzle/schema';
import { AdminAuthError, requirePermission } from '@/lib/auth';
import { db } from '@/lib/db';
import { isEmailConfigured, sendEmail } from '@/lib/email';
import { createResetToken, getResetIdentifier } from '@/lib/password-reset';
import { ROLES, isStaffRole, type StaffRole } from '@/lib/permissions';
import { getLinkBase } from '@/lib/site-url';
import { INVITE_HOURS, buildInviteEmail, buildInviteLink, parseMember, type MemberInput } from '@/lib/team';

/** `link` only comes when the email could not be sent, so the admin can pass it on. */
export type TeamResult = { ok: true; message: string; link?: string } | { ok: false; error: string };

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Invitation = { token: string; name: string | null; email: string; role: StaffRole };

/** A problem the admin can fix: undoes everything and is returned, because Next.js hides thrown messages in production. */
class TeamError extends Error {}

/**
 * Runs a change on the team. C4-TRACE: the admin rows are locked, so two admins cannot remove each other
 * at the same time and leave the store without any. Nobody changes their own access either.
 */
async function changeTeam<T>(targetId: number | null, change: (tx: Transaction) => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  const { userId } = await requirePermission('team');
  const actorId = Number(userId);
  try {
    const value = await db.transaction(async (tx) => {
      const admins = await tx.select({ id: users.id }).from(users).where(eq(users.role, 'admin')).orderBy(asc(users.id)).for('update');
      if (!admins.some(({ id }) => id === actorId)) throw new AdminAuthError('forbidden');
      if (targetId === actorId) throw new TeamError('No podés cambiar tu propio acceso. Pedíselo a otro administrador.');
      return change(tx);
    });
    revalidatePath('/admin/usuarios');
    return { ok: true, value };
  } catch (error) {
    if (error instanceof TeamError) return { ok: false, error: error.message };
    throw error;
  }
}

async function findMember(tx: Transaction, id: number) {
  const [member] = Number.isSafeInteger(id) && id > 0
    ? await tx.select({ id: users.id, name: users.name, email: users.email, role: users.role, password: users.password }).from(users).where(eq(users.id, id)).for('update').limit(1)
    : [];
  if (!member || !isStaffRole(member.role)) throw new TeamError('Esa persona ya no es parte del equipo. Recargá la página.');
  return { ...member, role: member.role };
}

/** Only the last link works. */
async function createInvitation(tx: Transaction, userId: number) {
  const identifier = getResetIdentifier(userId);
  const { token, hash } = createResetToken();
  await tx.delete(verificationTokens).where(eq(verificationTokens.identifier, identifier));
  await tx.insert(verificationTokens).values({ identifier, token: hash, expires: new Date(Date.now() + INVITE_HOURS * 3_600_000) });
  return token;
}

async function deliver({ token, name, email, role }: Invitation): Promise<TeamResult> {
  const settings = await getSettings();
  const link = buildInviteLink(getLinkBase(settings.publicSiteUrl), token);
  if (isEmailConfigured()) {
    try {
      await sendEmail({ to: email, ...buildInviteEmail({ link, name, role, storeName: settings.storeName || 'Tendencia Shop' }) });
      return { ok: true, message: `Le enviamos la invitación a ${email}. Vence en ${INVITE_HOURS} horas.` };
    } catch (error) {
      console.error('[team] invitation', error instanceof Error ? error.message : 'unknown error');
    }
  }
  return { ok: true, message: `No pudimos enviar el email a ${email}. Pasale este enlace solo a esa persona: vence en ${INVITE_HOURS} horas.`, link };
}

export async function inviteMember(input: MemberInput): Promise<TeamResult> {
  await requirePermission('team');
  const parsed = parseMember(input);
  if (!parsed.ok) return parsed;
  const { name, email, role } = parsed.data;

  const result = await changeTeam(null, async (tx): Promise<Invitation> => {
    const [existing] = await tx.select({ id: users.id, email: users.email, role: users.role }).from(users)
      .where(eq(sql`lower(${users.email})`, email)).orderBy(sql`${users.role} = 'customer'`, asc(users.id)).for('update').limit(1);
    if (existing && isStaffRole(existing.role)) throw new TeamError('Esa persona ya es parte del equipo. Cambiale el rol en la lista.');
    if (existing) {
      // C4-TRACE: signing up does not prove who owns the address, so whoever opened this account could
      // be somebody else. Without a password, only the person who receives the invitation gets in.
      await tx.update(users).set({ role, name, password: null }).where(eq(users.id, existing.id));
      return { token: await createInvitation(tx, existing.id), name, email: existing.email, role };
    }
    const [created] = await tx.insert(users).values({ name, email, role }).onConflictDoNothing({ target: users.email }).returning({ id: users.id });
    if (!created) throw new TeamError('Ese email se acaba de registrar. Probá de nuevo.');
    return { token: await createInvitation(tx, created.id), name, email, role };
  });
  return result.ok ? deliver(result.value) : result;
}

export async function resendInvitation(id: number): Promise<TeamResult> {
  const result = await changeTeam(id, async (tx): Promise<Invitation> => {
    const member = await findMember(tx, id);
    // C4-TRACE: the link can end up on the admin's screen, so it never exists for an account in use.
    if (member.password) throw new TeamError('Esa persona ya activó su cuenta. Si olvidó la contraseña, puede recuperarla desde Iniciar sesión.');
    return { token: await createInvitation(tx, id), name: member.name, email: member.email, role: member.role };
  });
  return result.ok ? deliver(result.value) : result;
}

export async function changeMemberRole(id: number, role: StaffRole): Promise<TeamResult> {
  const result = await changeTeam(id, async (tx) => {
    if (!isStaffRole(role)) throw new TeamError('Elegí un rol.');
    const member = await findMember(tx, id);
    await tx.update(users).set({ role }).where(eq(users.id, id));
    return member.name || member.email;
  });
  return result.ok ? { ok: true, message: `${result.value} ahora es ${ROLES[role].label}.` } : result;
}

/** The person keeps a customer account, with their orders. */
export async function removeMember(id: number): Promise<TeamResult> {
  const result = await changeTeam(id, async (tx) => {
    const member = await findMember(tx, id);
    await tx.update(users).set({ role: 'customer' }).where(eq(users.id, id));
    if (!member.password) await tx.delete(verificationTokens).where(eq(verificationTokens.identifier, getResetIdentifier(id)));
    return member.name || member.email;
  });
  return result.ok ? { ok: true, message: `${result.value} ya no puede entrar a la administración.` } : result;
}
