import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { eq, sql } from 'drizzle-orm';
import { users } from '@/drizzle/schema';
import { createAttemptLimiter, parseRegistration } from '@/lib/account';
import { db } from '@/lib/db';

// Many customers can share one mobile address, so the limit is generous.
const allowAttempt = createAttemptLimiter(20, 60 * 60 * 1000);

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = parseRegistration(body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    // C4-TRACE: a bot that fills the hidden field creates nothing.
    if (body.website) return NextResponse.json({ error: 'No pudimos crear la cuenta.' }, { status: 400 });

    // C4-TRACE: checked before hashing, which is slow on purpose.
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (!allowAttempt(ip)) {
      return NextResponse.json({ error: 'Hubo muchos intentos desde tu conexión. Probá más tarde.' }, { status: 429 });
    }

    const { name, email, password } = parsed.data;
    const taken = () => NextResponse.json({ error: 'El email ya está registrado' }, { status: 400 });
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(sql`lower(${users.email})`, email)).limit(1);
    if (existing) return taken();

    const [newUser] = await db
      .insert(users)
      .values({ name, email, password: await bcrypt.hash(password, 12), role: 'customer' })
      // Two requests at the same time: the second one finds the email taken.
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id, name: users.name, email: users.email });
    return newUser ? NextResponse.json(newUser) : taken();
  } catch (error) {
    console.error('Register error:', error);
    return NextResponse.json({ error: 'Error al crear la cuenta' }, { status: 500 });
  }
}
