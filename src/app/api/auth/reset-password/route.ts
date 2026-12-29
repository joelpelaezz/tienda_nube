import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { and, eq, gt } from 'drizzle-orm';
import { users, verificationTokens } from '@/drizzle/schema';
import { getPasswordError } from '@/lib/account';
import { db } from '@/lib/db';
import { clearLoginAttempts } from '@/lib/login-attempts';
import { hashResetToken, isResetToken, parseResetIdentifier } from '@/lib/password-reset';

const invalidLink = () => NextResponse.json({ error: 'El enlace venció o ya se usó. Pedí uno nuevo.', expired: true }, { status: 400 });

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    if (!isResetToken(body?.token)) return invalidLink();
    const password = typeof body.password === 'string' ? body.password : '';
    const passwordError = getPasswordError(password);
    if (passwordError) return NextResponse.json({ error: passwordError }, { status: 400 });

    const isValidToken = and(eq(verificationTokens.token, hashResetToken(body.token)), gt(verificationTokens.expires, new Date()));
    // Checked before hashing, which is slow on purpose.
    const [found] = await db.select({ identifier: verificationTokens.identifier }).from(verificationTokens).where(isValidToken).limit(1);
    const userId = found ? parseResetIdentifier(found.identifier) : null;
    if (!userId) return invalidLink();
    const hashedPassword = await bcrypt.hash(password, 12);

    const changed = await db.transaction(async (tx) => {
      // C4-TRACE: deleting the row claims it, so two requests cannot use the same link.
      const claimed = await tx.delete(verificationTokens).where(isValidToken).returning({ identifier: verificationTokens.identifier });
      if (!claimed.length) return null;
      const updated = await tx.update(users).set({ password: hashedPassword }).where(eq(users.id, userId)).returning({ email: users.email });
      return updated[0] ?? null;
    });
    if (!changed) return invalidLink();
    // The password is already changed: a failure here must not say otherwise.
    await clearLoginAttempts(changed.email, request.headers).catch((error) => console.error('[reset-password] attempts', error));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[reset-password]', error);
    return NextResponse.json({ error: 'No pudimos cambiar la contraseña. Intentá de nuevo.' }, { status: 500 });
  }
}
