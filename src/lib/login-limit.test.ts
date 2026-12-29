import { describe, expect, it } from 'vitest';
import { LOGIN_LIMITS, getAttemptKeys, isOverLimit } from './login-limit';

describe('getAttemptKeys', () => {
  const keys = getAttemptKeys('Ana@Tienda.com ', '200.1.2.3', 'secret');

  it('counts the same account whatever its capitals or spaces', () => {
    expect(getAttemptKeys('ana@tienda.com', '200.1.2.3', 'secret')).toEqual(keys);
  });

  it('separates accounts and connections', () => {
    const otherIp = getAttemptKeys('ana@tienda.com', '200.9.9.9', 'secret');
    expect(otherIp.account).toBe(keys.account);
    expect(otherIp.pair).not.toBe(keys.pair);
    expect(otherIp.ip).not.toBe(keys.ip);

    const otherAccount = getAttemptKeys('beto@tienda.com', '200.1.2.3', 'secret');
    expect(otherAccount.ip).toBe(keys.ip);
    expect(otherAccount.pair).not.toBe(keys.pair);
    expect(otherAccount.account).not.toBe(keys.account);
  });

  it('never saves the email or the address in the clear', () => {
    expect(JSON.stringify(keys)).not.toMatch(/ana|tienda|200\.1/i);
    expect(getAttemptKeys('ana@tienda.com', '200.1.2.3', 'other').ip).not.toBe(keys.ip);
  });

  it('cannot be confused with a password recovery token', () => {
    for (const key of Object.values(keys)) expect(key).toMatch(/^login:/);
  });
});

describe('isOverLimit', () => {
  const none = { pair: 0, ip: 0, account: 0 };

  it('allows every attempt up to the limit and refuses the next one', () => {
    for (const scope of ['pair', 'ip', 'account'] as const) {
      expect(isOverLimit({ ...none, [scope]: LOGIN_LIMITS[scope] })).toBe(false);
      expect(isOverLimit({ ...none, [scope]: LOGIN_LIMITS[scope] + 1 })).toBe(true);
    }
  });

  it('needs several connections to block an account for its owner', () => {
    expect(LOGIN_LIMITS.account).toBeGreaterThan(LOGIN_LIMITS.pair * 5);
  });
});
