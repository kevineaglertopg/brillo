import { describe, expect, it } from 'vitest';
import { MercadoPagoProvider, mapMpStatus } from '../../lib/payments/mercadopago';
import { PaymentError } from '../../lib/payments/types';

/** Fake fetch that records requests and answers from a script. */
function fakeFetch(responses: { status: number; body: unknown }[]) {
  const calls: { url: string; method: string; headers: Record<string, string>; body: any }[] = [];
  const impl = (async (url: string, init: RequestInit) => {
    calls.push({ url, method: init.method!, headers: init.headers as Record<string, string>, body: init.body ? JSON.parse(String(init.body)) : null });
    const r = responses.shift()!;
    return new Response(JSON.stringify(r.body), { status: r.status });
  }) as unknown as typeof fetch;
  return { calls, impl };
}

const input = {
  bookingId: 'b1', bookingCode: 'R-1', amount: 22140, description: 'Brillo', payerEmail: 'a@b.cl', holdOnly: true,
  platformFee: 4100, idempotencyKey: 'k1', cardToken: 'tok_123456', paymentMethodId: 'visa',
};

describe('Mercado Pago adapter', () => {
  it('maps payment statuses', () => {
    expect(mapMpStatus({ status: 'authorized' })).toBe('authorized');
    expect(mapMpStatus({ status: 'approved' })).toBe('captured');
    expect(mapMpStatus({ status: 'approved', transaction_amount_refunded: 100 })).toBe('partially_refunded');
    expect(mapMpStatus({ status: 'cancelled' })).toBe('voided');
    expect(mapMpStatus({ status: 'rejected' })).toBe('failed');
  });

  it('authorizes without capturing, with idempotency key and token', async () => {
    const f = fakeFetch([{ status: 201, body: { id: 99, status: 'authorized', transaction_amount: 22140 } }]);
    const mp = new MercadoPagoProvider('TEST-token', { fetchImpl: f.impl });
    const r = await mp.authorize(input);
    expect(r).toMatchObject({ providerPaymentId: '99', state: 'authorized' });
    expect(f.calls[0]).toMatchObject({ url: 'https://api.mercadopago.com/v1/payments', method: 'POST' });
    expect(f.calls[0].headers['X-Idempotency-Key']).toBe('k1');
    expect(f.calls[0].headers.Authorization).toBe('Bearer TEST-token');
    expect(f.calls[0].body).toMatchObject({ transaction_amount: 22140, capture: false, token: 'tok_123456', external_reference: 'b1', installments: 1 });
  });

  it('charges immediately when the booking is too far ahead for a hold', async () => {
    const f = fakeFetch([{ status: 201, body: { id: 5, status: 'approved', transaction_amount: 22140 } }]);
    const r = await new MercadoPagoProvider('T', { fetchImpl: f.impl }).authorize({ ...input, holdOnly: false });
    expect(f.calls[0].body.capture).toBe(true);
    expect(r.state).toBe('captured');
  });

  it('rejected cards are a non-retryable error', async () => {
    const f = fakeFetch([{ status: 201, body: { id: 6, status: 'rejected', status_detail: 'cc_rejected_insufficient_amount', transaction_amount: 1 } }]);
    await expect(new MercadoPagoProvider('T', { fetchImpl: f.impl }).authorize(input)).rejects.toMatchObject({ retryable: false });
  });

  it('captures a partial amount, voids and refunds', async () => {
    const f = fakeFetch([
      { status: 200, body: { id: 99, status: 'approved', transaction_amount: 15000 } },
      { status: 200, body: { id: 98, status: 'cancelled', transaction_amount: 100 } },
      { status: 201, body: { id: 1 } },
      { status: 200, body: { id: 97, status: 'approved', transaction_amount: 100, transaction_amount_refunded: 40 } },
    ]);
    const mp = new MercadoPagoProvider('T', { fetchImpl: f.impl });
    await mp.capture('99', 15000, 'c1');
    expect(f.calls[0]).toMatchObject({ method: 'PUT', url: 'https://api.mercadopago.com/v1/payments/99', body: { capture: true, transaction_amount: 15000 } });
    expect((await mp.void('98', 'v1')).state).toBe('voided');
    expect(f.calls[1].body).toEqual({ status: 'cancelled' });
    expect((await mp.refund('97', 40, 'r1')).state).toBe('partially_refunded');
    expect(f.calls[2]).toMatchObject({ method: 'POST', url: 'https://api.mercadopago.com/v1/payments/97/refunds', body: { amount: 40 } });
  });

  it('server errors and rate limits are retryable; client errors are not', async () => {
    const a = fakeFetch([{ status: 503, body: { message: 'down' } }]);
    await expect(new MercadoPagoProvider('T', { fetchImpl: a.impl }).capture('1', 1, 'x')).rejects.toMatchObject({ retryable: true });
    const b = fakeFetch([{ status: 400, body: { message: 'bad' } }]);
    const err = await new MercadoPagoProvider('T', { fetchImpl: b.impl }).capture('1', 1, 'y').catch((e) => e);
    expect(err).toBeInstanceOf(PaymentError);
    expect(err.retryable).toBe(false);
  });
});
