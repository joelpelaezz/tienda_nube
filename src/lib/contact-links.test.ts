import { describe, expect, it } from 'vitest';
import { getMailLink, getWhatsAppLink, toWhatsAppNumber } from './contact-links';

describe('toWhatsAppNumber', () => {
  it.each([
    ['381 555-1234', '5493815551234'],
    ['11 5555 1234', '5491155551234'],
    ['0381 155551234', '5493815551234'],
    ['011 15 5555-1234', '5491155551234'],
    ['02966 15 412345', '5492966412345'],
    ['+54 9 381 555 1234', '5493815551234'],
    ['+54 381 555 1234', '5493815551234'],
    ['0054 9 381 555 1234', '5493815551234'],
    ['+598 99 123 456', '59899123456'],
  ])('%s → %s', (phone, expected) => expect(toWhatsAppNumber(phone)).toBe(expected));

  it.each([null, '', 'abc', '4221234', '123456789012345678'])('rejects %s, which cannot be completed', (phone) => {
    expect(toWhatsAppNumber(phone)).toBeNull();
  });
});

describe('contact links', () => {
  it('encodes the text', () => {
    expect(getWhatsAppLink('3815551234', 'Hola Ana & Cía')).toBe('https://wa.me/5493815551234?text=Hola%20Ana%20%26%20C%C3%ADa');
    expect(getWhatsAppLink('123', 'Hola')).toBeNull();
    expect(getMailLink('ana@mail.com', 'Tu consulta', 'Hola,\n¿Cómo va?')).toBe('mailto:ana@mail.com?subject=Tu%20consulta&body=Hola%2C%0D%0A%C2%BFC%C3%B3mo%20va%3F');
  });

  it('does not let an address add mail headers', () => {
    expect(getMailLink('ana@mail.com?bcc=otro@mail.com', 'x', 'y')).toMatch(/^mailto:[^?]*%3Fbcc%3D[^?]*\?subject=/);
  });
});
