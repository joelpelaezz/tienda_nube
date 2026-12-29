import { describe, expect, it } from 'vitest';
import { buildResetEmail, createResetToken, getResetIdentifier, hashResetToken, isResetToken, parseResetIdentifier } from './password-reset';

describe('password reset tokens', () => {
  it('are random and saved only as a hash', () => {
    const first = createResetToken();
    expect(isResetToken(first.token)).toBe(true);
    expect(first.token).not.toBe(createResetToken().token);
    expect(first.hash).toBe(hashResetToken(first.token));
    expect(first.hash).not.toContain(first.token);
  });

  it.each([undefined, null, '', 'abc', { a: 1 }, 'x'.repeat(5000), `${'a'.repeat(42)}/`])('refuses %j', (value) => {
    expect(isResetToken(value)).toBe(false);
  });

  it('ties each token to one user', () => {
    expect(parseResetIdentifier(getResetIdentifier(12))).toBe(12);
    expect(parseResetIdentifier('otra-cosa:12')).toBeNull();
    expect(parseResetIdentifier('password-reset:0')).toBeNull();
  });
});

describe('buildResetEmail', () => {
  it('keeps the token out of what servers log and escapes the names', () => {
    const email = buildResetEmail({ siteUrl: 'https://tienda.com', token: 'abc', name: 'Ana', storeName: 'Tienda & Co' });
    expect(email.text).toContain('https://tienda.com/restablecer#token=abc');
    expect(email.html).toContain('href="https://tienda.com/restablecer#token=abc"');
    expect(email.html).toContain('Hola Ana:');
    expect(email.html).toContain('Tienda &amp; Co');
  });

  it('leaves out a name that could carry a link', () => {
    const email = buildResetEmail({ siteUrl: 'https://tienda.com', token: 'abc', name: 'Entrá a premio.com', storeName: 'Tienda' });
    expect(email.text).toMatch(/^Hola:/);
    expect(email.html).not.toContain('premio');
  });
});
