import { createHash, randomBytes } from 'crypto';
import { getGreeting, renderEmail } from './email-template';

export const RESET_TOKEN_MINUTES = 60;
/** Time before another email can be sent to the same account. */
export const RESET_COOLDOWN_MINUTES = 2;

const PREFIX = 'password-reset:';

export const hashResetToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** C4-TRACE: only the hash is saved, so reading the database does not give access to an account. */
export function createResetToken() {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashResetToken(token) };
}

export const isResetToken = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{43}$/.test(value);

/** Value of verification_tokens.identifier. */
export const getResetIdentifier = (userId: number) => `${PREFIX}${userId}`;

export function parseResetIdentifier(identifier: string): number | null {
  const id = identifier.startsWith(PREFIX) ? Number(identifier.slice(PREFIX.length)) : NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function buildResetEmail({ siteUrl, token, name, storeName }: { siteUrl: string; token: string; name: string | null; storeName: string }) {
  // C4-TRACE: browsers never send what follows "#", so the token stays out of server logs and referrers.
  const link = `${siteUrl}/restablecer#token=${token}`;
  const intro = `Recibimos un pedido para cambiar la contraseña de tu cuenta en ${storeName}.`;
  const outro = `El enlace vence en ${RESET_TOKEN_MINUTES} minutos y sirve una sola vez. Si no lo pediste vos, ignorá este mensaje: tu contraseña sigue siendo la misma.`;
  return {
    subject: `Cambiá tu contraseña de ${storeName}`,
    ...renderEmail({ greeting: getGreeting(name), intro, button: { label: 'Elegir una contraseña nueva', href: link }, outro }),
  };
}
