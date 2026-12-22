import { DEFAULT_SETTINGS, type PlatformSettings } from './settings';
import {
  EXTRAS,
  type BookingMode,
  type CleaningType,
  type EquipmentBy,
  type ExtraKey,
  type PriceSnapshot,
  type PropertySpec,
  type Recurrence,
} from './types';

export const roundTo500 = (n: number) => Math.round(n / 500) * 500;

/** Estimated hours of work, rounded to the quarter hour. */
export function estimateDuration(p: PropertySpec, type: CleaningType): number {
  let h = 1 + p.beds * 0.45 + p.baths * 0.5 + p.sqm / 70;
  if (type === 'deep') h *= 1.7;
  return Math.round(h * 4) / 4;
}

export interface QuoteInput {
  property: PropertySpec;
  type: CleaningType;
  extras: ExtraKey[];
  equipmentBy: EquipmentBy;
  mode: BookingMode;
  recurrence: Recurrence;
  startsAt: Date;
  now: Date;
  /** the chosen cleaner is past the first cleanings with this host. Unknown (open jobs) counts as new */
  knownCleaner?: boolean;
}

/** The client's fee: a percentage of the service, never under the minimum. */
const clientFee = (service: number, pct: number, min = 0) => Math.max(Math.round(service * pct), min);

export function quote(input: QuoteInput, s: PlatformSettings = DEFAULT_SETTINGS): PriceSnapshot {
  const { property, type, equipmentBy, mode, recurrence, startsAt, now } = input;
  validateProperty(property);
  const durationHours = estimateDuration(property, type);
  let base = durationHours * s.hourRate;
  if (equipmentBy === 'cleaner') base *= 1 + s.cleanerEquipmentPct;

  const extras = [...new Set(input.extras)].reduce((sum, k) => {
    if (!(k in EXTRAS)) throw new Error(`Extra desconocido: ${k}`);
    return sum + EXTRAS[k].price;
  }, 0);

  const hoursAhead = (startsAt.getTime() - now.getTime()) / 3_600_000;
  const urgent = hoursAhead < s.urgentWithinHours;
  const urgency = urgent ? roundTo500(base * s.urgencyPct) : 0;

  const service = roundTo500(base + extras + urgency);
  const byoc = mode === 'byoc';
  const regularFeePct = byoc ? s.byocFeePct : recurrence !== 'none' ? s.recurringFeePct : s.clientFeePct;
  const newPair = !byoc && recurrence === 'none' && !input.knownCleaner && s.newPairFeePct > regularFeePct;
  const feePct = newPair ? s.newPairFeePct : regularFeePct;
  const minFee = byoc ? 0 : s.minFeeClp;
  const commissionPct = byoc ? 0 : s.cleanerCommissionPct;
  const fee = clientFee(service, feePct, minFee);
  const cleanerPay = Math.round(service * (1 - commissionPct));

  return {
    durationHours,
    base: roundTo500(base),
    extras,
    urgency,
    urgent,
    service,
    fee,
    feePct,
    commission: service - cleanerPay,
    commissionPct,
    total: service + fee,
    cleanerPay,
    listCommissionPct: commissionPct,
    listFeePct: feePct,
    minFee,
    ...(newPair && { newPair: { jobs: s.newPairJobs, feePct: regularFeePct } }),
  };
}

/** The fee is the minimum per cleaning, not the percentage. */
export const isMinimumFee = (p: Pick<PriceSnapshot, 'service' | 'feePct' | 'fee'>) => p.fee > Math.round(p.service * p.feePct);

/**
 * The host already had their first cleanings with this cleaner: charge the regular fee
 * promised in the booking (keeping any prepay discount). The total can only go down.
 */
export function withKnownCleaner(price: PriceSnapshot): PriceSnapshot {
  if (!price.newPair) return price;
  const { newPair, ...rest } = price;
  const discount = (price.listFeePct ?? price.feePct) - price.feePct;
  const feePct = Math.max(0, Math.round((newPair.feePct - discount) * 1000) / 1000);
  const fee = Math.min(price.fee, clientFee(price.service, feePct, price.minFee));
  return { ...rest, listFeePct: newPair.feePct, feePct, fee, total: price.service + fee };
}

/**
 * Prepay by bank transfer (accounts enabled by an admin): the client fee drops by
 * `prepayFeeDiscountPct` points; Naki saves the card processor's fee, so it still
 * earns more per turn. `on = false` restores the list fee (e.g. switching back to card).
 */
export function withPrepay(price: PriceSnapshot, on: boolean, s: PlatformSettings = DEFAULT_SETTINGS): PriceSnapshot {
  const list = price.listFeePct ?? price.feePct;
  const feePct = on ? Math.max(0, Math.round((list - s.prepayFeeDiscountPct) * 1000) / 1000) : list;
  const fee = clientFee(price.service, feePct, price.minFee);
  return { ...price, listFeePct: list, feePct, fee, total: price.service + fee, prepay: on && feePct < list ? true : undefined };
}

function validateProperty(p: PropertySpec) {
  const ok =
    Number.isFinite(p.sqm) && p.sqm >= 10 && p.sqm <= 2000 &&
    Number.isInteger(p.beds) && p.beds >= 0 && p.beds <= 20 &&
    Number.isInteger(p.baths) && p.baths >= 0 && p.baths <= 20;
  if (!ok) throw new Error('Datos de la propiedad inválidos');
}

export function formatCLP(n: number): string {
  const v = Math.round(n || 0);
  return (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString('es-CL');
}
