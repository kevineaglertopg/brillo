/**
 * Payment provider abstraction.
 *
 * Legal design (see docs/legal-brief-es.md): Naki must not custody client
 * funds itself. The PSP authorizes (holds) the client's card for the booking,
 * and Naki only instructs it to capture / void / refund according to the
 * booking outcome. Card authorizations expire after 7 days, so cleanings scheduled
 * further ahead are paid close to the date (or charged now if the client prefers)
 * and holds that are about to expire are charged and settled with refunds instead.
 */
export type ProviderPaymentState = 'pending' | 'authorized' | 'captured' | 'partially_refunded' | 'refunded' | 'voided' | 'failed';

export interface AuthorizeInput {
  bookingId: string;
  bookingCode: string;
  amount: number;
  description: string;
  payerEmail: string;
  /** true: hold only (capture later). false: charge now (booking too far ahead for a hold). */
  holdOnly: boolean;
  /** Naki's expected share, for providers that split at the source */
  platformFee: number;
  idempotencyKey: string;
  /** card token from the provider's client-side form (Mercado Pago Card Payment Brick) */
  cardToken?: string;
  paymentMethodId?: string;
  issuerId?: string;
}

export interface ProviderResult {
  providerPaymentId: string;
  state: ProviderPaymentState;
  raw?: unknown;
}

export interface PaymentProvider {
  readonly name: string;
  /** whether the checkout needs a client-side card form */
  readonly needsCardForm: boolean;
  /** cleaner payouts happen automatically (split at source) instead of a manual transfer batch */
  readonly automaticPayouts: boolean;
  /** money moves by bank transfer done by staff: refunds become manual tasks in the admin panel */
  readonly manual?: boolean;
  authorize(input: AuthorizeInput): Promise<ProviderResult>;
  capture(providerPaymentId: string, amount: number, idempotencyKey: string): Promise<ProviderResult>;
  void(providerPaymentId: string, idempotencyKey: string): Promise<ProviderResult>;
  refund(providerPaymentId: string, amount: number, idempotencyKey: string): Promise<ProviderResult>;
  /** tips are a separate small charge; returns a link the client opens to pay */
  createTipLink(input: { bookingId: string; amount: number; description: string; idempotencyKey: string }): Promise<{ url: string; ref: string }>;
  /** read the current state of a payment (used by webhooks to avoid trusting the webhook body) */
  fetchState(providerPaymentId: string): Promise<ProviderResult>;
}

export class PaymentError extends Error {
  constructor(message: string, public retryable: boolean) {
    super(message);
    this.name = 'PaymentError';
  }
}
