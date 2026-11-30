import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { getSql } from '@/lib/db/postgres';
import { asService } from '@/lib/db/sql';
import { getPaymentProviders } from '@/lib/payments';
import { markPaymentSecured, type BookingRow } from '@/lib/services/bookings';

/**
 * Mercado Pago notifications. We never trust the body: we verify the signature
 * (x-signature, HMAC-SHA256 with MP_WEBHOOK_SECRET) and then re-read the payment
 * from the API before changing anything.
 */
export async function POST(req: NextRequest) {
  const url = req.nextUrl;
  const body = (await req.json().catch(() => ({}))) as { type?: string; data?: { id?: string | number } };
  const dataId = String(url.searchParams.get('data.id') ?? body.data?.id ?? '');
  if (!dataId || (body.type && body.type !== 'payment')) return NextResponse.json({ ignored: true });
  if (!verifySignature(req, dataId)) return NextResponse.json({ error: 'firma inválida' }, { status: 401 });

  const provider = getPaymentProviders().mercadopago;
  if (!provider) return NextResponse.json({ error: 'Mercado Pago no configurado' }, { status: 503 });
  const state = await provider.fetchState(dataId);
  await asService(getSql(), async (tx) => {
    const [pay] = await tx.query<{ id: string; booking_id: string; state: string }>(
      `update public.payments set state = $2, raw = $3, updated_at = now() where provider = 'mercadopago' and provider_payment_id = $1 returning id, booking_id, state`,
      [dataId, state.state, JSON.stringify(state.raw ?? null)],
    );
    if (!pay) return;
    const [b] = await tx.query<BookingRow>('select * from public.bookings where id = $1', [pay.booking_id]);
    // a payment that was pending review at the PSP got approved later: publish the job
    if (b && b.payment_state === 'pending' && (state.state === 'authorized' || state.state === 'captured'))
      await markPaymentSecured(tx, b, state.state, null);
  });
  return NextResponse.json({ ok: true });
}

function verifySignature(req: NextRequest, dataId: string): boolean {
  const secret = process.env.MP_WEBHOOK_SECRET;
  if (!secret) return false;
  const sig = req.headers.get('x-signature') ?? '';
  const requestId = req.headers.get('x-request-id') ?? '';
  const parts = Object.fromEntries(sig.split(',').map((p) => p.trim().split('=') as [string, string]));
  if (!parts.ts || !parts.v1) return false;
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${parts.ts};`;
  const expected = createHmac('sha256', secret).update(manifest).digest('hex');
  return expected.length === parts.v1.length && timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1));
}
