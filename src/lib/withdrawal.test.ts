import { describe, expect, it } from 'vitest';
import { buildWithdrawalMessage, createWithdrawalCode, getWithdrawalCode, parseWithdrawalRequest } from './withdrawal';

describe('withdrawal requests', () => {
  it('needs only a name and an email', () => {
    expect(parseWithdrawalRequest({ name: ' Ana ', email: ' ANA@Mail.com ' })).toEqual({
      ok: true, data: { name: 'Ana', email: 'ana@mail.com', phone: '', orderNumber: '', reason: '' },
    });
  });
  it('explains what is wrong', () => {
    expect(parseWithdrawalRequest({ name: '', email: 'ana@mail.com' }).ok).toBe(false);
    expect(parseWithdrawalRequest({ name: 'Ana', email: 'ana' }).ok).toBe(false);
    expect(parseWithdrawalRequest({ name: 'Ana', email: 'a@b.co', reason: 'x'.repeat(2001) }).ok).toBe(false);
    expect(parseWithdrawalRequest(null).ok).toBe(false);
  });
  it('creates codes that are dated in Argentina and hard to repeat', () => {
    const code = createWithdrawalCode(new Date('2026-12-30T01:00:00Z'));
    expect(code).toMatch(/^AR-20261229-[A-HJ-NP-Z2-9]{6}$/);
    expect(createWithdrawalCode(new Date())).not.toBe(createWithdrawalCode(new Date()));
  });
  it('can be recognized later among the other messages', () => {
    const code = createWithdrawalCode(new Date());
    const message = buildWithdrawalMessage(code, { name: 'Ana', email: 'a@b.co', phone: '', orderNumber: 'TS-1', reason: '' });
    expect(message).toContain('Pedido: TS-1');
    expect(getWithdrawalCode(message)).toBe(code);
    expect(getWithdrawalCode('Hola, quiero devolver AR-20261229-ABCDEF')).toBeNull();
  });
});
