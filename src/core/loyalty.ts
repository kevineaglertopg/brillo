/**
 * Retention rules: staying on the platform must be worth more than arranging
 * jobs privately. A cleaner's commission falls as their track record grows,
 * and falls further with hosts they already work for repeatedly (the pairs most
 * tempted to leave). Pure functions, no I/O.
 */
import { DEFAULT_SETTINGS, type LoyaltyTier, type PlatformSettings } from './settings';
import type { PriceSnapshot } from './types';

export interface CleanerTrackRecord {
  jobsCompleted: number;
  /** null until the cleaner has history */
  reliabilityPct: number | null;
  ratingAvg: number;
  ratingCount: number;
  /** completed jobs for the host of the booking being priced */
  jobsWithClient: number;
}

function qualifies(t: LoyaltyTier, r: CleanerTrackRecord): boolean {
  if (r.jobsCompleted < t.minJobs) return false;
  if (t.minReliabilityPct != null && (r.reliabilityPct ?? 0) < t.minReliabilityPct) return false;
  if (t.minRating != null && (r.ratingCount === 0 || r.ratingAvg < t.minRating)) return false;
  return true;
}

const byJobs = (s: PlatformSettings) => [...s.loyaltyTiers].sort((a, b) => a.minJobs - b.minJobs);

/** Highest tier the cleaner qualifies for (the first tier is the default). */
export function cleanerTier(r: CleanerTrackRecord, s: PlatformSettings = DEFAULT_SETTINGS): LoyaltyTier {
  const tiers = byJobs(s);
  let best = tiers[0];
  for (const t of tiers) if (qualifies(t, r) && t.commissionPct <= best.commissionPct) best = t;
  return best;
}

/** The next tier up and what is still missing to reach it, for the cleaner's profile. */
export function nextTier(r: CleanerTrackRecord, s: PlatformSettings = DEFAULT_SETTINGS): { tier: LoyaltyTier; missing: string[] } | null {
  const current = cleanerTier(r, s);
  const t = byJobs(s).find((x) => x.commissionPct < current.commissionPct);
  if (!t) return null;
  const missing: string[] = [];
  if (r.jobsCompleted < t.minJobs) missing.push(`${t.minJobs - r.jobsCompleted} trabajos más`);
  if (t.minReliabilityPct != null && (r.reliabilityPct ?? 0) < t.minReliabilityPct) missing.push(`cumplimiento de ${t.minReliabilityPct}% o más`);
  if (t.minRating != null && (r.ratingCount === 0 || r.ratingAvg < t.minRating)) missing.push(`calificación de ${t.minRating.toFixed(1)}★ o más`);
  return { tier: t, missing };
}

/** Commission for this cleaner on a booking with this host. Never above the platform's base commission. */
export function commissionFor(r: CleanerTrackRecord, s: PlatformSettings = DEFAULT_SETTINGS): { pct: number; reason: string } {
  const tier = cleanerTier(r, s);
  let pct = Math.min(tier.commissionPct, s.cleanerCommissionPct);
  let reason = `Nivel ${tier.label}`;
  if (r.jobsWithClient >= s.repeatClientJobs && s.repeatClientCommissionPct < pct) {
    pct = s.repeatClientCommissionPct;
    reason = 'Cliente recurrente';
  }
  return { pct, reason };
}

/**
 * Re-price the cleaner's side of a booking with a (lower) commission. The client's
 * total never changes; only the split between the cleaner and the platform does.
 * Bookings without commission (BYOC) are left as they are.
 */
export function withCommission(price: PriceSnapshot, pct: number, reason?: string): PriceSnapshot {
  const list = price.listCommissionPct ?? price.commissionPct;
  if (list === 0) return price;
  const applied = Math.max(0, Math.min(pct, list));
  const cleanerPay = Math.round(price.service * (1 - applied));
  return {
    ...price,
    listCommissionPct: list,
    commissionPct: applied,
    commission: price.service - cleanerPay,
    cleanerPay,
    commissionReason: applied < list ? reason : undefined,
  };
}
