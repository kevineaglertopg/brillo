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
}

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
  const feePct = byoc ? s.byocFeePct : recurrence !== 'none' ? s.recurringFeePct : s.clientFeePct;
  const commissionPct = byoc ? 0 : s.cleanerCommissionPct;
  const fee = Math.round(service * feePct);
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
  };
}

/**
 * Prepay by bank transfer (accounts enabled by an admin): the client fee drops by
 * `prepayFeeDiscountPct` points; Brillo saves the card processor's fee, so it still
 * earns more per turn. `on = false` restores the list fee (e.g. switching back to card).
 */
export function withPrepay(price: PriceSnapshot, on: boolean, s: PlatformSettings = DEFAULT_SETTINGS): PriceSnapshot {
  const list = price.listFeePct ?? price.feePct;
  const feePct = on ? Math.max(0, Math.round((list - s.prepayFeeDiscountPct) * 1000) / 1000) : list;
  const fee = Math.round(price.service * feePct);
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
