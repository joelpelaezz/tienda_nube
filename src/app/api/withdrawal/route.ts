import { createHash } from 'crypto';
import { and, count, eq, gte, like } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { contactMessages } from '@/drizzle/schema';
import { db } from '@/lib/db';
import { buildWithdrawalMessage, createWithdrawalCode, parseWithdrawalRequest } from '@/lib/withdrawal';

export const dynamic = 'force-dynamic';

const LIMIT = 10;
const WINDOW_MS = 60 * 60 * 1000;

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = parseWithdrawalRequest(body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    const now = new Date();
    const code = createWithdrawalCode(now);
    // C4-TRACE: a bot that fills the hidden field gets a normal answer and nothing is saved.
    if (body.website) return NextResponse.json({ ok: true, code });

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const ipHash = createHash('sha256').update(ip).digest('hex');
    // C4-TRACE: a legal right must not be refused lightly; many customers can share one mobile address.
    const [recent] = await db.select({ value: count() }).from(contactMessages).where(and(
      eq(contactMessages.ipHash, ipHash),
      gte(contactMessages.createdAt, new Date(now.getTime() - WINDOW_MS)),
      like(contactMessages.message, 'Solicitud de arrepentimiento %'),
    ));
    if ((recent?.value ?? 0) >= LIMIT) {
      return NextResponse.json({ error: 'Recibimos muchas solicitudes desde tu conexión. Probá más tarde o escribinos desde la página de contacto.' }, { status: 429 });
    }

    const { name, email, phone } = parsed.data;
    await db.insert(contactMessages).values({ name, email, phone: phone || null, message: buildWithdrawalMessage(code, parsed.data), ipHash });
    return NextResponse.json({ ok: true, code });
  } catch (error) {
    console.error('[POST /api/withdrawal]', error);
    return NextResponse.json({ error: 'No pudimos registrar tu solicitud. Intentá de nuevo.' }, { status: 500 });
  }
}
