/**
 * Naki's electronic receipts. Only the simulation exists: it numbers documents SIM-1, SIM-2… and
 * sends nothing to the SII. A real provider implements the same interface.
 */
import type { Sql } from '@/lib/db/sql';

export interface TaxProvider {
  readonly name: string;
  readonly simulated: boolean;
  issue(tx: Sql, doc: { idempotencyKey: string; net: number; iva: number; total: number }): Promise<{ folio: string }>;
}

export class SimulatedTax implements TaxProvider {
  readonly name = 'simulado';
  readonly simulated = true;
  async issue(tx: Sql) {
    const [{ n }] = await tx.query<{ n: string }>(`select nextval('public.simulated_folio_seq')::text n`);
    return { folio: `SIM-${n}` };
  }
}

/** null when payments are real and no provider is connected: real sales must wait for a real document. */
export const getTaxProvider = (paymentsProvider: string): TaxProvider | null => (paymentsProvider === 'mock' ? new SimulatedTax() : null);
