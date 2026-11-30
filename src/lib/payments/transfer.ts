import { PaymentError, type AuthorizeInput, type PaymentProvider, type ProviderResult } from './types';

/**
 * Bank transfer ("transferencia bancaria") paid by the host to Brillo's account.
 * There is no API: the payment stays `pending` until an admin confirms the money
 * arrived; refunds are bank transfers that an admin performs and records.
 *
 * Unlike card payments (held by the PSP), here the money sits in Brillo's bank
 * account until the booking is settled — see the legal brief (custody of funds).
 */
export class TransferProvider implements PaymentProvider {
  readonly name = 'transfer';
  readonly needsCardForm = false;
  readonly automaticPayouts = false;
  readonly manual = true;

  async authorize(i: AuthorizeInput): Promise<ProviderResult> {
    return { providerPaymentId: `trf_${i.bookingCode}_${i.idempotencyKey.slice(-8)}`, state: 'pending' };
  }
  async capture(id: string): Promise<ProviderResult> {
    return { providerPaymentId: id, state: 'captured' };
  }
  async void(id: string): Promise<ProviderResult> {
    return { providerPaymentId: id, state: 'voided' };
  }
  async refund(): Promise<ProviderResult> {
    throw new PaymentError('Los reembolsos por transferencia los hace un administrador', false);
  }
  async createTipLink(): Promise<{ url: string; ref: string }> {
    throw new PaymentError('Las propinas se pagan con tarjeta', false);
  }
  async fetchState(id: string): Promise<ProviderResult> {
    return { providerPaymentId: id, state: 'pending' };
  }
}

export interface TransferDetails {
  bank: string;
  accountType: string;
  accountNumber: string;
  holder: string;
  rut: string;
  email: string;
  /** true when the real account is not configured yet (demo data is shown) */
  demo: boolean;
}

export function transferDetails(): TransferDetails {
  const e = process.env;
  if (e.TRANSFER_ACCOUNT_NUMBER)
    return {
      bank: e.TRANSFER_BANK ?? '',
      accountType: e.TRANSFER_ACCOUNT_TYPE ?? 'Cuenta corriente',
      accountNumber: e.TRANSFER_ACCOUNT_NUMBER,
      holder: e.TRANSFER_HOLDER ?? 'Brillo SpA',
      rut: e.TRANSFER_RUT ?? '',
      email: e.TRANSFER_EMAIL ?? '',
      demo: false,
    };
  return { bank: 'Banco de ejemplo', accountType: 'Cuenta corriente', accountNumber: '00-000-00000-00', holder: 'Brillo SpA (en formación)', rut: '77.777.777-7', email: 'pagos@brillo.cl', demo: true };
}
