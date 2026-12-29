import { getGreeting, renderEmail } from './email-template';
import { ROLES, isStaffRole, type StaffRole } from './permissions';

export const INVITE_HOURS = 48;

export type MemberInput = { name: string; email: string; role: StaffRole };

export function parseMember(body: unknown): { ok: true; data: MemberInput } | { ok: false; error: string } {
  const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!name || name.length > 120) return { ok: false, error: 'Escribí el nombre de la persona.' };
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 180) return { ok: false, error: 'Escribí un email válido.' };
  if (!isStaffRole(input.role)) return { ok: false, error: 'Elegí un rol.' };
  return { ok: true, data: { name, email, role: input.role } };
}

/** The same page as password recovery. C4-TRACE: browsers never send what follows "#", so the token stays out of server logs. */
export const buildInviteLink = (siteUrl: string, token: string) => `${siteUrl}/restablecer?invitacion=1#token=${token}`;

export function buildInviteEmail({ link, name, role, storeName }: { link: string; name: string | null; role: StaffRole; storeName: string }) {
  return {
    subject: `Te sumaron al equipo de ${storeName}`,
    ...renderEmail({
      greeting: getGreeting(name),
      intro: `Ya tenés acceso a la administración de ${storeName} con el rol ${ROLES[role].label}. Elegí tu contraseña para empezar.`,
      button: { label: 'Elegir mi contraseña', href: link },
      outro: `El enlace vence en ${INVITE_HOURS} horas y sirve una sola vez. Si no esperabas este mensaje, ignoralo.`,
    }),
  };
}
