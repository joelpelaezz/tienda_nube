import { describe, expect, it } from 'vitest';
import { getMessageReply, getMessageStatusChange, getMessageStatusesForFilter, isMessageStatus, parseMessageFilter } from './messages';

const now = new Date('2026-12-28T12:00:00Z');
const before = new Date('2026-12-20T12:00:00Z');

describe('message filters', () => {
  it('opens on what is still unanswered', () => {
    expect(parseMessageFilter(undefined)).toBe('sin-responder');
    expect(parseMessageFilter('cualquiera')).toBe('sin-responder');
    expect(parseMessageFilter('archivados')).toBe('archivados');
    expect(getMessageStatusesForFilter('sin-responder')).toEqual(['new', 'read']);
    expect(getMessageStatusesForFilter('todos')).toBeNull();
  });
  it('knows the valid statuses', () => {
    expect(isMessageStatus('replied')).toBe(true);
    expect(isMessageStatus('deleted')).toBe(false);
  });
});

describe('getMessageStatusChange', () => {
  it('records the first time it was read', () => {
    expect(getMessageStatusChange({ readAt: null, repliedAt: null }, 'read', now)).toEqual({ status: 'read', readAt: now, repliedAt: null });
    expect(getMessageStatusChange({ readAt: before, repliedAt: null }, 'replied', now)).toEqual({ status: 'replied', readAt: before, repliedAt: now });
  });
  it('keeps the reply date when archiving and restoring', () => {
    const replied = { readAt: before, repliedAt: before };
    expect(getMessageStatusChange(replied, 'archived', now)).toEqual({ status: 'archived', readAt: before, repliedAt: before });
    expect(getMessageStatusChange(replied, 'replied', now).repliedAt).toEqual(before);
  });
  it('forgets the dates that no longer apply', () => {
    const replied = { readAt: before, repliedAt: before };
    expect(getMessageStatusChange(replied, 'read', now)).toEqual({ status: 'read', readAt: before, repliedAt: null });
    expect(getMessageStatusChange(replied, 'new', now)).toEqual({ status: 'new', readAt: null, repliedAt: null });
  });
});

it('getMessageReply greets by first name and quotes the message', () => {
  const reply = getMessageReply({ name: ' Ana María Paz ', message: 'Hola\n¿Hacen envíos?' }, 'Mi Tienda');
  expect(reply.subject).toBe('Tu consulta en Mi Tienda');
  expect(reply.body).toBe('Hola Ana:\n\n\n\nMi Tienda\n\nTu mensaje:\n> Hola\n> ¿Hacen envíos?');
});

it('getMessageReply sends the identification code of a withdrawal request', () => {
  expect(getMessageReply({ name: 'Ana', message: 'Solicitud de arrepentimiento AR-20261229-ABCDEF\nPedido: TS-1' }, 'Mi Tienda').subject)
    .toBe('Tu solicitud de arrepentimiento AR-20261229-ABCDEF');
});
