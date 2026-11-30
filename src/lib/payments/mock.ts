import { PaymentError, type AuthorizeInput, type PaymentProvider, type ProviderResult } from './types';

interface MockPayment {
  id: string;
  amount: number;
  captured: number;
  refunded: number;
  state: ProviderResult['state'];
}

/**
 * In-memory provider for development, demos and tests. Behaves like a card
 * PSP: holds, partial capture, void, refunds, idempotency. Set
 * `failNext` to simulate outages.
 */
export class MockProvider implements PaymentProvider {
  readonly name = 'mock';
  readonly needsCardForm = false;
  readonly automaticPayouts = false;
  private payments = new Map<string, MockPayment>();
  private seen = new Map<string, ProviderResult>();
  failNext = 0;
  calls: string[] = [];

  /** lenient: unknown payment ids (e.g. created by the dev seed in another process) are treated as held. */
  constructor(private opts: { lenient?: boolean } = {}) {}

  private once(key: string, fn: () => ProviderResult): ProviderResult {
    const prev = this.seen.get(key);
    if (prev) return prev;
    if (this.failNext > 0) {
      this.failNext--;
      throw new PaymentError('Proveedor no disponible (simulado)', true);
    }
    const r = fn();
    this.seen.set(key, r);
    return r;
  }

  private get(id: string) {
    let p = this.payments.get(id);
    if (!p && this.opts.lenient && id.startsWith('mock_')) {
      p = { id, amount: Number.MAX_SAFE_INTEGER, captured: 0, refunded: 0, state: 'authorized' };
      this.payments.set(id, p);
    }
    if (!p) throw new PaymentError('Pago no encontrado', false);
    return p;
  }

  private res(p: MockPayment): ProviderResult {
    return { providerPaymentId: p.id, state: p.state, raw: { ...p } };
  }

  async authorize(i: AuthorizeInput) {
    this.calls.push(`authorize:${i.amount}:${i.holdOnly ? 'hold' : 'charge'}`);
    return this.once(i.idempotencyKey, () => {
      const p: MockPayment = { id: 'mock_' + Math.random().toString(36).slice(2, 10), amount: i.amount, captured: i.holdOnly ? 0 : i.amount, refunded: 0, state: i.holdOnly ? 'authorized' : 'captured' };
      this.payments.set(p.id, p);
      return this.res(p);
    });
  }

  async capture(id: string, amount: number, key: string) {
    this.calls.push(`capture:${amount}`);
    return this.once(key, () => {
      const p = this.get(id);
      if (p.state !== 'authorized') throw new PaymentError(`No se puede capturar en estado ${p.state}`, false);
      if (p.amount === Number.MAX_SAFE_INTEGER) p.amount = amount; // lenient placeholder
      if (amount > p.amount) throw new PaymentError('Monto mayor al autorizado', false);
      p.captured = amount;
      p.state = amount < p.amount ? 'partially_refunded' : 'captured';
      return this.res(p);
    });
  }

  async void(id: string, key: string) {
    this.calls.push('void');
    return this.once(key, () => {
      const p = this.get(id);
      if (p.state !== 'authorized') throw new PaymentError(`No se puede anular en estado ${p.state}`, false);
      p.state = 'voided';
      return this.res(p);
    });
  }

  async refund(id: string, amount: number, key: string) {
    this.calls.push(`refund:${amount}`);
    return this.once(key, () => {
      const p = this.get(id);
      if (p.captured - p.refunded < amount) throw new PaymentError('Monto de reembolso excede lo cobrado', false);
      p.refunded += amount;
      p.state = p.refunded >= p.captured ? 'refunded' : 'partially_refunded';
      return this.res(p);
    });
  }

  async createTipLink(i: { bookingId: string; amount: number; idempotencyKey: string }) {
    this.calls.push(`tip:${i.amount}`);
    return { url: `/reservas/${i.bookingId}?propina=simulada`, ref: 'mock_tip_' + i.idempotencyKey.slice(0, 8) };
  }

  async fetchState(id: string) {
    return this.res(this.get(id));
  }
}
