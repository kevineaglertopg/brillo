/**
 * Bank transfers to cleaners. Only the simulation exists today; a real service (Fintoc or a bank)
 * implements the same interface. See docs/automatizacion.md.
 */
export interface TransferRequest {
  /** the same key always means the same transfer: sending it twice never pays twice */
  idempotencyKey: string;
  amount: number;
  bank: string;
  type: 'corriente' | 'vista';
  number: string;
  holderName: string;
  holderRut: string;
  comment: string;
}

export interface TransferResult {
  /** failed: the money certainly did not leave. When in doubt, answer 'pending' or throw */
  state: 'pending' | 'succeeded' | 'failed';
  ref: string | null;
  error?: string;
}

export interface PayoutProvider {
  readonly name: string;
  readonly simulated: boolean;
  send(t: TransferRequest): Promise<TransferResult>;
}

/** Moves no money. Accounts ending in 0000 are rejected, to show what a failed transfer looks like. */
export class SimulatedPayouts implements PayoutProvider {
  readonly name = 'simulado';
  readonly simulated = true;
  async send(t: TransferRequest): Promise<TransferResult> {
    if (t.number.endsWith('0000')) return { state: 'failed', ref: null, error: 'Cuenta rechazada por el banco (simulado)' };
    return { state: 'succeeded', ref: `SIM-${t.idempotencyKey.slice(0, 8).toUpperCase()}` };
  }
}

/** null when payments are real and no transfer service is connected: a debt must never look paid by a simulation. */
export function getPayoutProvider(paymentsProvider: string): PayoutProvider | null {
  return paymentsProvider === 'mock' ? new SimulatedPayouts() : null;
}
