import { randomUUID } from 'crypto';
import { and, count, eq, gt, inArray, like, lt, or } from 'drizzle-orm';
import { verificationTokens } from '@/drizzle/schema';
import { db } from '@/lib/db';
import { ATTEMPT_PREFIX, LOGIN_WINDOW_MINUTES, getAttemptKeys, isOverLimit } from '@/lib/login-limit';

/** Vercel overwrites this header, so the visitor cannot choose its value there. */
const getIp = (headers: Headers) => headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';

const getKeys = (email: string, headers: Headers) =>
  getAttemptKeys(email, getIp(headers), process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? '');

/**
 * Counts a login attempt in the database, which every server instance shares. Returns null when there
 * were too many; otherwise call `succeed()` once the password is right.
 */
export async function startLoginAttempt(email: string, headers: Headers) {
  const keys = getKeys(email, headers);
  const token = randomUUID();
  const now = new Date();
  const expires = new Date(now.getTime() + LOGIN_WINDOW_MINUTES * 60_000);

  // C4-TRACE: the attempt is saved before counting, so requests sent at the same time see each other.
  await db.insert(verificationTokens).values(Object.values(keys).map((identifier) => ({ identifier, token, expires })));
  const rows = await db
    .select({ identifier: verificationTokens.identifier, total: count() })
    .from(verificationTokens)
    .where(and(inArray(verificationTokens.identifier, Object.values(keys)), gt(verificationTokens.expires, now)))
    .groupBy(verificationTokens.identifier);
  const total = (identifier: string) => rows.find((row) => row.identifier === identifier)?.total ?? 0;

  if (isOverLimit({ pair: total(keys.pair), ip: total(keys.ip), account: total(keys.account) })) {
    // Refused attempts do not count: insisting neither extends the wait nor fills the table.
    await db.delete(verificationTokens).where(and(inArray(verificationTokens.identifier, Object.values(keys)), eq(verificationTokens.token, token)));
    return null;
  }

  return {
    /** Forgets this attempt and the customer's earlier mistakes, but not those made with other accounts. */
    succeed: async () => {
      await db.delete(verificationTokens).where(or(
        eq(verificationTokens.identifier, keys.pair),
        and(inArray(verificationTokens.identifier, Object.values(keys)), eq(verificationTokens.token, token)),
        and(like(verificationTokens.identifier, `${ATTEMPT_PREFIX}%`), lt(verificationTokens.expires, now)),
      ));
    },
  };
}

/** After recovering the password, the customer can log in without waiting. */
export async function clearLoginAttempts(email: string, headers: Headers) {
  const { pair, account } = getKeys(email, headers);
  await db.delete(verificationTokens).where(inArray(verificationTokens.identifier, [pair, account]));
}
