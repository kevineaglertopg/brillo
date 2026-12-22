/**
 * Mercado Pago (Chile) adapter — REST API, no SDK.
 *
 * Model: Naki is the collector through its Mercado Pago account acting as
 * collection agent ("mandato de cobro") for the cleaner; cards are AUTHORIZED
 * with `capture: false` and captured (fully or partially) or cancelled when the
 * booking is settled. Cleaner payouts are a staff-approved bank transfer batch.
 *
 * ⚠️  Verify in the Mercado Pago sandbox before going live:
 *   - authorization lifetime for Chilean cards (documented as 7 days; see `authorizeDaysBefore` and `holdMaxDays`)
 *   - partial capture support (`transaction_amount` lower than authorized on PUT)
 *   - whether a split/marketplace model (OAuth per cleaner + application_fee) is preferable
 *     after the legal review — it would let Mercado Pago pay cleaners directly.
 */
import { PaymentError, type AuthorizeInput, type PaymentProvider, type ProviderPaymentState, type ProviderResult } from './types';

const API = 'https://api.mercadopago.com';

interface MpPayment {
  id: number;
  status: string;
  status_detail?: string;
  transaction_amount: number;
  transaction_amount_refunded?: number;
  captured?: boolean;
}

export function mapMpStatus(p: Pick<MpPayment, 'status' | 'captured' | 'transaction_amount_refunded'>): ProviderPaymentState {
  switch (p.status) {
    case 'authorized':
      return 'authorized';
    case 'approved':
      return (p.transaction_amount_refunded ?? 0) > 0 ? 'partially_refunded' : 'captured';
    case 'refunded':
      return 'refunded';
    case 'cancelled':
      return 'voided';
    case 'pending':
    case 'in_process':
      return 'pending';
    case 'charged_back':
      return 'refunded';
    default:
      return 'failed'; // rejected, etc.
  }
}

export class MercadoPagoProvider implements PaymentProvider {
  readonly name = 'mercadopago';
  readonly needsCardForm = true;
  readonly automaticPayouts = false;

  constructor(
    private accessToken: string,
    private opts: { notificationUrl?: string; siteUrl?: string; fetchImpl?: typeof fetch } = {},
  ) {}

  private async call<T>(method: string, path: string, body: unknown, idempotencyKey?: string): Promise<T> {
    const f = this.opts.fetchImpl ?? fetch;
    let res: Response;
    try {
      res = await f(API + path, {
        method,
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json',
          ...(idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : {}),
        },
        body: body == null ? undefined : JSON.stringify(body),
      });
    } catch (e) {
      throw new PaymentError(`Mercado Pago no responde: ${(e as Error).message}`, true);
    }
    const data = (await res.json().catch(() => ({}))) as T & { message?: string };
    if (!res.ok) throw new PaymentError(`Mercado Pago ${res.status}: ${data.message ?? 'error'}`, res.status >= 500 || res.status === 429);
    return data;
  }

  private result(p: MpPayment): ProviderResult {
    return { providerPaymentId: String(p.id), state: mapMpStatus(p), raw: { id: p.id, status: p.status, status_detail: p.status_detail } };
  }

  async authorize(i: AuthorizeInput) {
    if (!i.cardToken || !i.paymentMethodId) throw new PaymentError('Faltan datos de la tarjeta', false);
    const p = await this.call<MpPayment>(
      'POST',
      '/v1/payments',
      {
        transaction_amount: i.amount,
        token: i.cardToken,
        payment_method_id: i.paymentMethodId,
        issuer_id: i.issuerId,
        installments: 1,
        capture: !i.holdOnly,
        description: i.description,
        external_reference: i.bookingId,
        statement_descriptor: 'NAKI',
        payer: { email: i.payerEmail },
        notification_url: this.opts.notificationUrl,
        metadata: { booking_code: i.bookingCode },
      },
      i.idempotencyKey,
    );
    const r = this.result(p);
    if (r.state === 'failed') throw new PaymentError(`Pago rechazado (${p.status_detail ?? p.status})`, false);
    return r;
  }

  async capture(id: string, amount: number, key: string) {
    return this.result(await this.call<MpPayment>('PUT', `/v1/payments/${id}`, { capture: true, transaction_amount: amount }, key));
  }

  async void(id: string, key: string) {
    return this.result(await this.call<MpPayment>('PUT', `/v1/payments/${id}`, { status: 'cancelled' }, key));
  }

  async refund(id: string, amount: number, key: string) {
    await this.call('POST', `/v1/payments/${id}/refunds`, { amount }, key);
    return this.fetchState(id);
  }

  async createTipLink(i: { bookingId: string; amount: number; description: string; idempotencyKey: string }) {
    const pref = await this.call<{ id: string; init_point: string }>(
      'POST',
      '/checkout/preferences',
      {
        items: [{ title: i.description, quantity: 1, unit_price: i.amount, currency_id: 'CLP' }],
        external_reference: `tip:${i.bookingId}`,
        notification_url: this.opts.notificationUrl,
        back_urls: this.opts.siteUrl ? { success: `${this.opts.siteUrl}/reservas/${i.bookingId}` } : undefined,
      },
      i.idempotencyKey,
    );
    return { url: pref.init_point, ref: pref.id };
  }

  async fetchState(id: string) {
    return this.result(await this.call<MpPayment>('GET', `/v1/payments/${id}`, null));
  }
}
