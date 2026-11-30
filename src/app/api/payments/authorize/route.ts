import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { currentUserId } from '@/lib/auth';
import { deps, userMessage } from '@/lib/server';
import { authorizePayment } from '@/lib/services/bookings';

const Body = z.object({
  bookingId: z.string().uuid(),
  token: z.string().min(8).max(200),
  paymentMethodId: z.string().min(2).max(40),
  issuerId: z.string().max(40).optional(),
});

/** Card Payment Brick submits the one-time card token here. */
export async function POST(req: NextRequest) {
  const uid = await currentUserId();
  if (!uid) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });
  const { bookingId, token, paymentMethodId, issuerId } = parsed.data;
  try {
    const r = await authorizePayment(deps(), uid, bookingId, { token, paymentMethodId, issuerId });
    return NextResponse.json(r);
  } catch (e) {
    return NextResponse.json({ error: userMessage(e) }, { status: 400 });
  }
}
