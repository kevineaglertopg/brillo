/**
 * Naki domain types. All money is in Chilean pesos (CLP), integer, no decimals.
 */

export type Role = 'client' | 'cleaner' | 'support' | 'admin';

export type CleaningType = 'turnover' | 'deep';
export type EquipmentBy = 'client' | 'cleaner';
/** market: posted to all eligible cleaners. direct: sent to one chosen cleaner. byoc: "bring your own cleaner" (host invites their cleaner, lower fee). */
export type BookingMode = 'market' | 'direct' | 'byoc';
export type Recurrence = 'none' | 'weekly' | 'biweekly' | 'monthly';

export const EXTRAS = {
  laundry: { label: 'Lavandería', price: 6000 },
  sheets: { label: 'Cambio de ropa de cama', price: 3000 },
  restock: { label: 'Reposición de amenities', price: 2500 },
  dishes: { label: 'Lavado de platos', price: 2500 },
  fridge: { label: 'Limpieza de refrigerador', price: 4000 },
  balcony: { label: 'Balcón / exterior', price: 4500 },
} as const;
export type ExtraKey = keyof typeof EXTRAS;

/** short_rental: Airbnb / arriendo corto. home: a household's own home. office: offices and small commercial spaces. */
export type PropertyUsage = 'short_rental' | 'home' | 'office';

export const USAGE_LABEL: Record<PropertyUsage, string> = { short_rental: 'Airbnb', home: 'Hogar', office: 'Oficina' };

/** Which extras make sense for each kind of property */
const EXTRA_USAGES: Record<ExtraKey, PropertyUsage[]> = {
  laundry: ['short_rental', 'home'],
  sheets: ['short_rental', 'home'],
  restock: ['short_rental'],
  dishes: ['short_rental', 'home', 'office'],
  fridge: ['short_rental', 'home', 'office'],
  balcony: ['short_rental', 'home', 'office'],
};

export function extrasFor(usage: PropertyUsage): ExtraKey[] {
  return (Object.keys(EXTRA_USAGES) as ExtraKey[]).filter((k) => EXTRA_USAGES[k].includes(usage));
}

/** @deprecated use extrasFor(usage) */
export const RENTAL_ONLY_EXTRAS: ExtraKey[] = ['restock'];

export function cleaningLabel(type: CleaningType, usage: PropertyUsage = 'short_rental'): string {
  if (type === 'deep') return 'Limpieza profunda';
  if (usage === 'office') return 'Limpieza de oficina';
  return usage === 'home' ? 'Limpieza regular' : 'Entre huéspedes';
}

export interface PropertySpec {
  sqm: number;
  beds: number;
  baths: number;
}

export type BookingStatus =
  | 'requested' // direct request waiting for the chosen cleaner
  | 'open' // visible in the marketplace, no cleaner yet
  | 'accepted' // cleaner assigned
  | 'in_progress' // cleaner checked in
  | 'submitted' // cleaner submitted evidence; review window running
  | 'disputed' // client asked for a (partial) refund
  | 'completed' // money released (fully or partially) to the cleaner
  | 'cancelled'
  | 'refunded'; // closed with 100% refund

/**
 * Payment state as reported by the payment provider (PSP).
 * Naki never custodies funds: the PSP authorizes ("holds") the client's
 * payment and Naki only instructs it to capture, void or refund.
 */
export type PaymentState =
  | 'pending' // not yet authorized (e.g. booking far in the future)
  | 'authorized' // funds held on the client's card by the PSP
  | 'captured'
  | 'partially_refunded'
  | 'refunded'
  | 'voided';

export interface PriceSnapshot {
  durationHours: number;
  base: number;
  extras: number;
  urgency: number;
  urgent: boolean;
  /** price of the cleaning service itself */
  service: number;
  /** client service fee charged by Naki on top of the service */
  fee: number;
  feePct: number;
  /** commission Naki keeps from the service */
  commission: number;
  commissionPct: number;
  /** what the client pays: service + fee */
  total: number;
  /** what the cleaner receives: service - commission */
  cleanerPay: number;
  /** commission before any loyalty discount (the cleaner's tier is applied when they accept) */
  listCommissionPct?: number;
  /** loyalty tier or reason that set the commission, e.g. "Oro" or "Cliente recurrente" */
  commissionReason?: string;
  /** client fee before the prepay discount */
  listFeePct?: number;
  /** the client fee was lowered because the account prepays by bank transfer */
  prepay?: boolean;
  /** smallest fee promised when the booking was made; missing on bookings made before there was one */
  minFee?: number;
  /** priced as a first cleaning with a new cleaner: from cleaning number `jobs` + 1 with the same cleaner the fee is `feePct` */
  newPair?: { jobs: number; feePct: number };
}

/** Earned by usage, never sold: plus = fixed cleaner + replacement priority; pro = also first replacement, photo report, priority support. */
export type ClientLevel = 'basic' | 'plus' | 'pro';

export type DisputeReason =
  | 'incomplete'
  | 'quality'
  | 'damage'
  | 'missing_item' // possible theft: goes straight to Support, no negotiation
  | 'no_show'
  | 'late'
  | 'other';

export type DisputeParty = 'client' | 'cleaner' | 'support' | 'system';

export interface DisputeProposal {
  by: 'client' | 'cleaner';
  /** refund percentage to the client, 0..100 */
  refundPct: number;
}

export interface Dispute {
  reason: DisputeReason;
  detail: string;
  openedAt: string;
  proposal: DisputeProposal;
  escalated: boolean;
  escalatedAt: string | null;
  resolution: null | {
    how: 'agreement' | 'support';
    refundPct: number;
    note: string;
    at: string;
  };
}

/** The subset of a booking the state machine needs. */
export interface BookingState {
  id: string;
  clientId: string;
  cleanerId: string | null;
  mode: BookingMode;
  status: BookingStatus;
  payment: PaymentState;
  startsAt: string; // ISO
  price: PriceSnapshot;
  /** urgency bonus paid to the cleaner, funded by the platform */
  bonus: number;
  tip: number;
  submittedAt: string | null;
  reviewDeadline: string | null;
  checkedInAt?: string | null;
  dispute: Dispute | null;
  /** the host's usage level when the booking was made (sets replacement priority) */
  clientLevel?: ClientLevel;
}

export interface Actor {
  id: string;
  role: Role | 'system';
  /** cleaners only: identity + background check + payout account approved */
  verified?: boolean;
  /** cleaners only: invited by a specific host (BYOC); can only take that host's jobs */
  invitedBy?: string | null;
}

export type LedgerType =
  | 'client_charge'
  | 'client_refund'
  | 'cleaner_payout'
  | 'platform_revenue'
  | 'platform_bonus_cost'
  | 'tip';

export interface LedgerEntry {
  type: LedgerType;
  amount: number;
  party: 'client' | 'cleaner' | 'platform';
  description: string;
}

export type PaymentOp =
  | { kind: 'capture'; amount: number }
  | { kind: 'void' }
  | { kind: 'refund'; amount: number }
  | { kind: 'charge_tip'; amount: number };

export interface Notification {
  to: 'client' | 'cleaner' | 'staff' | string;
  text: string;
}

export interface Effects {
  ledger: LedgerEntry[];
  payments: PaymentOp[];
  notify: Notification[];
  events: string[];
  /** a commitment the cleaner did not keep: lowers their reliability index (no fines, no automatic suspension) */
  incident?: { cleanerId: string; kind: 'late_cancel' | 'no_show' };
}
