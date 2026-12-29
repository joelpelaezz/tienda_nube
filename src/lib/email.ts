const RESEND_API = 'https://api.resend.com/emails';

/** EMAIL_FROM must belong to a domain verified in Resend, e.g. "Tendencia Shop <hola@tendenciashop.com.ar>". */
const getConfig = () => ({ apiKey: process.env.RESEND_API_KEY?.trim(), from: process.env.EMAIL_FROM?.trim() });

export function isEmailConfigured(): boolean {
  const { apiKey, from } = getConfig();
  return Boolean(apiKey && from);
}

export type EmailMessage = { to: string; subject: string; text: string; html: string; replyTo?: string };

export async function sendEmail({ replyTo, ...message }: EmailMessage): Promise<void> {
  const { apiKey, from } = getConfig();
  if (!apiKey || !from) throw new Error('Email is not configured');
  const response = await fetch(RESEND_API, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, ...message, ...(replyTo ? { reply_to: replyTo } : {}) }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    // C4-TRACE: only the error code is reported; the message may repeat the customer's address.
    const body = await response.json().catch(() => null) as { name?: unknown } | null;
    throw new Error(`Resend refused the email: ${response.status} ${typeof body?.name === 'string' ? body.name : ''}`.trim());
  }
}
