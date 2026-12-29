/**
 * "Botón de arrepentimiento" (Disposición 954/2025): the customer asks without signing up or any other
 * step, and gets an identification code by the same means. Requests are saved with the contact messages.
 */
export type WithdrawalRequest = { name: string; email: string; phone: string; orderNumber: string; reason: string };

const HEADING = 'Solicitud de arrepentimiento';
// Without characters that are confused when read aloud.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function parseWithdrawalRequest(body: unknown): { ok: true; data: WithdrawalRequest } | { ok: false; error: string } {
  const source = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const text = (key: string) => (typeof source[key] === 'string' ? source[key].trim() : '');
  const data = {
    name: text('name'), email: text('email').toLowerCase(), phone: text('phone'), orderNumber: text('orderNumber'), reason: text('reason'),
  };
  if (!data.name || data.name.length > 120) return { ok: false, error: 'Escribí tu nombre y apellido.' };
  if (!/^\S+@\S+\.\S+$/.test(data.email) || data.email.length > 180) return { ok: false, error: 'Escribí un email válido, por ejemplo ana@mail.com.' };
  if (data.phone.length > 40) return { ok: false, error: 'El teléfono es demasiado largo.' };
  if (data.orderNumber.length > 60) return { ok: false, error: 'El número de pedido es demasiado largo.' };
  if (data.reason.length > 2000) return { ok: false, error: 'El comentario puede tener hasta 2000 caracteres.' };
  return { ok: true, data };
}

export function createWithdrawalCode(now: Date): string {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(now).replaceAll('-', '');
  const random = Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('');
  return `AR-${day}-${random}`;
}

export function buildWithdrawalMessage(code: string, { orderNumber, reason }: WithdrawalRequest): string {
  return [
    `${HEADING} ${code}`,
    `Pedido: ${orderNumber || 'no lo indicó'}`,
    ...(reason ? [`Comentario: ${reason}`] : []),
  ].join('\n');
}

export function getWithdrawalCode(message: string): string | null {
  return message.match(new RegExp(`^${HEADING} (AR-\\d{8}-[A-Z2-9]{6})(?:\\n|$)`))?.[1] ?? null;
}
