import { createHash, randomBytes } from 'crypto';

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

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

export function buildResetEmail({ siteUrl, token, name, storeName }: { siteUrl: string; token: string; name: string | null; storeName: string }) {
  // C4-TRACE: browsers never send what follows "#", so the token stays out of server logs and referrers.
  const link = `${siteUrl}/restablecer#token=${token}`;
  const greeting = name ? `Hola ${name}:` : 'Hola:';
  const intro = `Recibimos un pedido para cambiar la contraseña de tu cuenta en ${storeName}.`;
  const outro = `El enlace vence en ${RESET_TOKEN_MINUTES} minutos y sirve una sola vez. Si no lo pediste vos, ignorá este mensaje: tu contraseña sigue siendo la misma.`;
  return {
    subject: `Cambiá tu contraseña de ${storeName}`,
    text: `${greeting}\n\n${intro}\n\nElegí una nueva acá:\n${link}\n\n${outro}`,
    html: `<div style="max-width:480px;margin:0 auto;font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#393D36">
<p>${escapeHtml(greeting)}</p><p>${escapeHtml(intro)}</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 24px;background:#02285B;color:#ffffff;text-decoration:none;font-weight:bold">Elegir una contraseña nueva</a></p>
<p>${escapeHtml(outro)}</p></div>`,
  };
}
