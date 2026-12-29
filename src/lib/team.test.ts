import { describe, expect, it } from 'vitest';
import { buildInviteEmail, buildInviteLink, parseMember } from './team';

describe('parseMember', () => {
  it('cleans the data', () => {
    expect(parseMember({ name: ' Ana Paz ', email: ' ANA@Mail.com ', role: 'moderator' })).toEqual({ ok: true, data: { name: 'Ana Paz', email: 'ana@mail.com', role: 'moderator' } });
  });

  it('refuses missing data and roles that are not of the team', () => {
    for (const change of [{ name: '' }, { name: 'a'.repeat(121) }, { email: 'ana' }, { email: null }, { role: 'customer' }, { role: 'root' }, { role: undefined }]) {
      expect(parseMember({ name: 'Ana', email: 'ana@mail.com', role: 'seller', ...change }).ok).toBe(false);
    }
    expect(parseMember(null).ok).toBe(false);
  });
});

describe('buildInviteEmail', () => {
  it('says the role and keeps the token out of what servers log', () => {
    const link = buildInviteLink('https://tienda.com', 'abc');
    expect(new URL(link).search).not.toContain('abc');
    const email = buildInviteEmail({ link, name: 'Ana', role: 'moderator', storeName: 'Mi Tienda' });
    expect(email.subject).toContain('Mi Tienda');
    expect(email.text).toContain('Moderador');
    expect(email.text).toContain(link);
    expect(email.text).toContain('48 horas');
  });
});
