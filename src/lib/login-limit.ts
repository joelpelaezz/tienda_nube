import { createHmac } from 'crypto';

export const LOGIN_WINDOW_MINUTES = 15;

/**
 * Failed attempts allowed per window.
 * C4-TRACE: `pair` (one account from one connection) stops ordinary guessing without letting a stranger
 * lock the owner out; `ip` stops one connection from trying many accounts; `account` is high on purpose
 * and only stops guessing spread over many connections.
 */
export const LOGIN_LIMITS = { pair: 8, ip: 50, account: 60 };

export type AttemptScope = keyof typeof LOGIN_LIMITS;

export const ATTEMPT_PREFIX = 'login:';

/** Values of verification_tokens.identifier. The email and the address are not saved in the clear. */
export function getAttemptKeys(email: string, ip: string, secret: string): Record<AttemptScope, string> {
  const account = email.trim().toLowerCase();
  const key = (scope: AttemptScope, value: string) =>
    `${ATTEMPT_PREFIX}${scope}:${createHmac('sha256', secret).update(`${scope}\n${value}`).digest('base64url')}`;
  return { pair: key('pair', `${ip}\n${account}`), ip: key('ip', ip), account: key('account', account) };
}

/** The counts include the current attempt. */
export const isOverLimit = (counts: Record<AttemptScope, number>) =>
  (Object.keys(LOGIN_LIMITS) as AttemptScope[]).some((scope) => counts[scope] > LOGIN_LIMITS[scope]);
