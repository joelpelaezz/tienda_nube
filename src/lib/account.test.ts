import { describe, expect, it } from 'vitest';
import { createAttemptLimiter, getSafeCallbackUrl, parseRegistration } from './account';

describe('getSafeCallbackUrl', () => {
  it('keeps pages of the store', () => {
    expect(getSafeCallbackUrl('/checkout')).toBe('/checkout');
    expect(getSafeCallbackUrl('/mis-pedidos/12?a=1#b')).toBe('/mis-pedidos/12?a=1#b');
  });

  it.each([undefined, '', 'checkout', 'https://otro.com', '//otro.com', '/\\otro.com', '/\t/otro.com', '/..//otro.com', 'javascript:alert(1)', ['/checkout'], '/ingresar', '/registro?x=1'])(
    'sends %j to the home page', (value) => expect(getSafeCallbackUrl(value)).toBe('/'),
  );
});

describe('parseRegistration', () => {
  const valid = { name: ' Ana Gómez ', email: ' Ana@Mail.com ', password: 'secreta123' };

  it('cleans the name and the email, never the password', () => {
    expect(parseRegistration({ ...valid, password: ' secreta123 ' })).toEqual({
      ok: true, data: { name: 'Ana Gómez', email: 'ana@mail.com', password: ' secreta123 ' },
    });
  });

  it.each([
    null, [], { ...valid, name: ' ' }, { ...valid, name: 'a'.repeat(121) }, { ...valid, email: 'ana' },
    { ...valid, email: `${'a'.repeat(180)}@mail.com` }, { ...valid, email: { x: 1 } }, { ...valid, password: 12345678 },
  ])('refuses %j', (body) => expect(parseRegistration(body).ok).toBe(false));

  it('asks for 8 characters and refuses what bcrypt would cut', () => {
    expect(parseRegistration({ ...valid, password: '1234567' })).toMatchObject({ ok: false, error: expect.stringContaining('8') });
    expect(parseRegistration({ ...valid, password: 'a'.repeat(72) }).ok).toBe(true);
    expect(parseRegistration({ ...valid, password: 'ñ'.repeat(37) }).ok).toBe(false);
  });
});

describe('createAttemptLimiter', () => {
  it('refuses after the limit and allows again when the window ends', () => {
    const allow = createAttemptLimiter(2, 1000);
    expect([allow('a', 0), allow('a', 10), allow('a', 20), allow('b', 20)]).toEqual([true, true, false, true]);
    expect(allow('a', 1000)).toBe(true);
  });
});
