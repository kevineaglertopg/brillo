/** Pure rules of the daily automation: bank accounts, alerts, replacement offers and Naki's receipts. */
import type { PriceSnapshot } from './types';

// ───────────── payouts ─────────────

export const BANKS = [
  'Banco de Chile', 'BancoEstado', 'Santander', 'Bci', 'Scotiabank', 'Itaú', 'Banco Falabella', 'Banco Ripley', 'Banco Security',
  'Banco BICE', 'Banco Consorcio', 'Banco Internacional', 'Coopeuch', 'Mercado Pago', 'Tenpo', 'Prepago Los Héroes',
] as const;

export const ACCOUNT_TYPES: Record<'corriente' | 'vista', [string, string]> = {
  vista: ['Cuenta vista o CuentaRUT', 'Sight account or CuentaRUT'],
  corriente: ['Cuenta corriente', 'Checking account'],
};

/** "•••• 4821": enough to recognise an account without showing it. */
export const maskAccount = (n: string) => `•••• ${n.replace(/\D/g, '').slice(-4)}`;

/** An account replaced this recently is a classic sign of a stolen login: a person looks before paying. */
export const ACCOUNT_CHANGE_WATCH_HOURS = 48;

// ───────────── alerts ─────────────

export type AlertLevel = 'urgent' | 'normal' | 'silent';

/** Texts where being late costs someone a date or money. These also go by WhatsApp. */
const URGENT: RegExp[] = [
  /^Ya puedes pagar la limpieza /,
  /^Último aviso: paga la limpieza /,
  /^Liberamos la limpieza /,
  /^La limpieza está lista\. /,
  /^Tienes una solicitud directa de limpieza /,
  /^Te ofrecemos primero /,
  /^Turno urgente en /,
  /^Tu limpiador canceló\. /,
  /^No logramos asignar un limpiador /,
  /^El cliente canceló la reserva\./,
  /^El cliente reportó /,
  /^Soporte retiró tu asignación /,
  /^(\[Cliente Pro\] )?URGENTE: /,
  /^(\[Cliente Pro\] )?Turno .+ sin limpiador /,
];
/** Already on screen, or not worth an email. */
const SILENT: RegExp[] = [/^El limpiador llegó y comenzó la limpieza\./, /^La solicitud directa venció /, /^🎁/];

export function alertLevel(text: string): AlertLevel {
  if (URGENT.some((r) => r.test(text))) return 'urgent';
  return SILENT.some((r) => r.test(text)) ? 'silent' : 'normal';
}

/** Chilean mobile as +569XXXXXXXX, or null when it is not one. */
export function chileanMobile(phone: string | null | undefined): string | null {
  const d = (phone ?? '').replace(/\D/g, '').replace(/^56/, '');
  return /^9\d{8}$/.test(d) ? `+56${d}` : null;
}

// ───────────── replacement offers ─────────────

/** People asked one at a time before the job is announced to everyone. */
export const MAX_OFFERS = 5;

/** Minutes each person has to answer. 0: too close to the start, tell everyone at once. */
export function offerMinutes(hoursToStart: number): number {
  if (hoursToStart < 3) return 0;
  if (hoursToStart < 12) return 15;
  if (hoursToStart < 24) return 30;
  return 60;
}

// ───────────── receipts ─────────────

const IVA = 0.19;

/** Naki's prices include IVA. */
export function splitIva(total: number) {
  const net = Math.round(total / (1 + IVA));
  return { net, iva: total - net, total };
}

/**
 * What Naki earned from a settled booking, before any urgency bonus it paid for.
 * A partial refund lowers the host's fee and the cleaner's commission in the same proportion.
 */
export function nakiIncome(price: Pick<PriceSnapshot, 'fee' | 'cleanerPay' | 'total'>, refund: number) {
  const kept = Math.max(0, price.total - refund);
  const share = price.total > 0 ? kept / price.total : 0;
  const clientFee = Math.round(price.fee * share);
  const cleanerCommission = Math.max(0, kept - clientFee - Math.round(price.cleanerPay * share));
  return { clientFee, cleanerCommission };
}
