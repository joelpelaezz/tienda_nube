import { after, NextResponse } from 'next/server';
import { and, eq, gt, lte, sql } from 'drizzle-orm';
import { getSettings } from '@/app/admin/configuracion/actions';
import { users, verificationTokens } from '@/drizzle/schema';
import { createAttemptLimiter } from '@/lib/account';
import { db } from '@/lib/db';
import { isEmailConfigured, sendEmail } from '@/lib/email';
import { getLinkBase } from '@/lib/site-url';
import { RESET_COOLDOWN_MINUTES, RESET_TOKEN_MINUTES, buildResetEmail, createResetToken, getResetIdentifier } from '@/lib/password-reset';

const allowAttempt = createAttemptLimiter(10, 60 * 60 * 1000);

async function sendResetLink(email: string) {
  const [user] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(eq(sql`lower(${users.email})`, email))
    // Old accounts may differ only in capitals; login gives priority to the exact address too.
    .orderBy(sql`${users.email} = ${email} desc`)
    .limit(1);
  if (!user) return;

  const identifier = getResetIdentifier(user.id);
  const [recent] = await db.select({ expires: verificationTokens.expires }).from(verificationTokens).where(and(
    eq(verificationTokens.identifier, identifier),
    gt(verificationTokens.expires, new Date(Date.now() + (RESET_TOKEN_MINUTES - RESET_COOLDOWN_MINUTES) * 60_000)),
    // A team invitation lasts longer than any reset link and must not block this email.
    lte(verificationTokens.expires, new Date(Date.now() + RESET_TOKEN_MINUTES * 60_000)),
  )).limit(1);
  if (recent) return;

  const { token, hash } = createResetToken();
  // Only the last link works.
  await db.transaction(async (tx) => {
    await tx.delete(verificationTokens).where(eq(verificationTokens.identifier, identifier));
    await tx.insert(verificationTokens).values({ identifier, token: hash, expires: new Date(Date.now() + RESET_TOKEN_MINUTES * 60_000) });
  });

  try {
    const settings = await getSettings();
    // C4-TRACE: the address comes from the store settings, never from the request, which an attacker controls.
    const siteUrl = getLinkBase(settings.publicSiteUrl);
    await sendEmail({ to: user.email, ...buildResetEmail({ siteUrl, token, name: user.name, storeName: settings.storeName || 'Tendencia Shop' }) });
  } catch (error) {
    // Without this, the customer would have to wait to try again.
    await db.delete(verificationTokens).where(eq(verificationTokens.token, hash));
    throw error;
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 180) {
    return NextResponse.json({ error: 'Ingresá un email válido.' }, { status: 400 });
  }
  if (!isEmailConfigured()) {
    return NextResponse.json({ error: 'Por ahora no podemos enviarte el email. Escribinos y te ayudamos.' }, { status: 503 });
  }
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (!allowAttempt(ip)) {
    return NextResponse.json({ error: 'Hubo muchos intentos desde tu conexión. Probá más tarde.' }, { status: 429 });
  }

  // C4-TRACE: the work runs after the answer, so neither its text nor its timing tells whether the account exists.
  after(() => sendResetLink(email).catch((error) => console.error('[forgot-password]', error instanceof Error ? error.message : 'unknown error')));
  return NextResponse.json({ ok: true });
}
