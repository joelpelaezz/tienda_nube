import { afterEach, describe, expect, it, vi } from 'vitest';
import { isEmailConfigured, sendEmail } from './email';

const message = { to: 'ana@mail.com', subject: 'Hola', text: 'Hola', html: '<p>Hola</p>' };

describe('email', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it('needs both the key and the sender', async () => {
    vi.stubEnv('RESEND_API_KEY', 'key');
    vi.stubEnv('EMAIL_FROM', '');
    expect(isEmailConfigured()).toBe(false);
    await expect(sendEmail(message)).rejects.toThrow('not configured');
  });

  it('sends the message and reports a refusal without the address', async () => {
    vi.stubEnv('RESEND_API_KEY', 'key');
    vi.stubEnv('EMAIL_FROM', 'Tienda <hola@tienda.com>');
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response('{}')).mockResolvedValueOnce(Response.json({ name: 'daily_quota_exceeded', message: 'ana@mail.com' }, { status: 429 }));
    vi.stubGlobal('fetch', fetchMock);
    await sendEmail(message);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers.Authorization).toBe('Bearer key');
    expect(JSON.parse(init.body)).toEqual({ from: 'Tienda <hola@tienda.com>', ...message });
    await expect(sendEmail(message)).rejects.toThrow('Resend refused the email: 429 daily_quota_exceeded');
  });
});
