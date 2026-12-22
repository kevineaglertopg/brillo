import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, SYSTEM, commissionFor, computeSettlement, cleanerTier, dueSystemAction, levelUpMessage, nextClientLevel, nextTier, quote, transition, withCommission, withPrepay, type Actor, type BookingState } from '..';
import { payoutDueAt, payoutPromise } from '../../lib/services/time';

const rec = (o: Partial<Parameters<typeof cleanerTier>[0]> = {}) => ({ jobsCompleted: 0, reliabilityPct: null, ratingAvg: 0, ratingCount: 0, jobsWithClient: 0, ...o });

describe('loyalty commission', () => {
  it('lowers the commission as the track record grows', () => {
    expect(cleanerTier(rec()).key).toBe('inicial');
    expect(cleanerTier(rec({ jobsCompleted: 25, reliabilityPct: 92, ratingAvg: 4.8, ratingCount: 10 })).key).toBe('plata');
    expect(cleanerTier(rec({ jobsCompleted: 80, reliabilityPct: 97, ratingAvg: 4.9, ratingCount: 40 })).key).toBe('oro');
    // many jobs but unreliable: stays where reliability allows
    expect(cleanerTier(rec({ jobsCompleted: 80, reliabilityPct: 85, ratingAvg: 4.9, ratingCount: 40 })).key).toBe('inicial');
    expect(nextTier(rec({ jobsCompleted: 5 }))?.missing).toEqual(['15 trabajos más', 'cumplimiento de 90% o más', 'calificación de 4.5★ o más']);
    expect(nextTier(rec({ jobsCompleted: 80, reliabilityPct: 97, ratingAvg: 4.9, ratingCount: 40 }))).toBeNull();
  });

  it('gives the repeat-client rate to pairs that already work together', () => {
    expect(commissionFor(rec({ jobsWithClient: 2 }))).toEqual({ pct: 0.1, reason: 'Nivel Inicial' });
    expect(commissionFor(rec({ jobsWithClient: 3 }))).toEqual({ pct: 0.05, reason: 'Cliente recurrente' });
    // never above the platform's base commission, even with a misconfigured tier
    expect(commissionFor(rec(), { ...DEFAULT_SETTINGS, cleanerCommissionPct: 0.08 }).pct).toBe(0.08);
  });

  it('re-prices only the cleaner side; the client total and the money invariant hold', () => {
    const p = quote({ property: { sqm: 55, beds: 1, baths: 1 }, type: 'turnover', extras: [], equipmentBy: 'client', mode: 'market', recurrence: 'none', startsAt: new Date('2026-12-10T12:00:00Z'), now: new Date('2026-12-01T12:00:00Z') });
    const q = withCommission(p, 0.05, 'Nivel Oro');
    expect(q.total).toBe(p.total);
    expect(q.cleanerPay).toBe(Math.round(p.service * 0.95));
    expect(q.commission + q.cleanerPay).toBe(q.service);
    expect(q.commissionReason).toBe('Nivel Oro');
    // never raises it, and can be reset to the list rate
    expect(withCommission(p, 0.2).commissionPct).toBe(0.1);
    expect(withCommission(q, 0.1).cleanerPay).toBe(p.cleanerPay);
    for (const pct of [0, 10, 37, 100]) {
      const s = computeSettlement({ price: q, bonus: 500 }, pct);
      expect(s.total - s.refund).toBe(s.cleanerPayout + s.platformNet);
    }
  });

  it('prepay by transfer takes 3 points off the client fee, and can be undone', () => {
    const base = { property: { sqm: 110, beds: 3, baths: 2 }, type: 'turnover' as const, extras: [], equipmentBy: 'client' as const, mode: 'market' as const, recurrence: 'none' as const, startsAt: new Date('2026-12-10T12:00:00Z'), now: new Date('2026-12-01T12:00:00Z') };
    const p = quote(base);
    const pre = withPrepay(p, true);
    expect(pre).toMatchObject({ feePct: 0.12, listFeePct: 0.15, prepay: true, cleanerPay: p.cleanerPay });
    expect(pre.total).toBe(pre.service + Math.round(pre.service * 0.12));
    expect(withPrepay(pre, true).feePct).toBe(0.12); // idempotent
    expect(withPrepay(pre, false)).toMatchObject({ feePct: 0.15, total: p.total, prepay: undefined });
    expect(withPrepay(quote({ ...base, recurrence: 'weekly' }), true).feePct).toBe(0.05); // homes with recurring bookings: 8 % → 5 %
  });
});

describe('client levels', () => {
  const u = (recentTurns: number, keepTurns = recentTurns, prepayEnabled = false) => ({ recentTurns, keepTurns, prepayEnabled });
  it('go up with usage, are kept through a slow month and come down quietly', () => {
    expect(nextClientLevel('basic', u(3))).toBe('basic');
    expect(nextClientLevel('basic', u(4))).toBe('plus');
    expect(nextClientLevel('plus', u(10))).toBe('pro');
    expect(nextClientLevel('pro', u(2, 11))).toBe('pro'); // slow month, still 10+ over 60 days
    expect(nextClientLevel('pro', u(2, 6))).toBe('plus');
    expect(nextClientLevel('plus', u(0, 1))).toBe('basic');
    expect(nextClientLevel('basic', u(0, 0, true))).toBe('plus'); // prepay accounts (offices) start at Plus
    expect(levelUpMessage('plus')).toMatch(/limpiadora fija/);
    expect(levelUpMessage('basic')).toBeNull();
  });
});

describe('replacement guarantee', () => {
  const T0 = new Date('2026-12-01T10:00:00Z');
  const at = (h: number) => new Date(T0.getTime() + h * 3_600_000);
  const cleaner: Actor = { id: 'k1', role: 'cleaner', verified: true };
  const price = quote({ property: { sqm: 55, beds: 1, baths: 1 }, type: 'turnover', extras: [], equipmentBy: 'client', mode: 'market', recurrence: 'none', startsAt: at(72), now: T0 });
  const b = (o: Partial<BookingState> = {}): BookingState => ({ id: 'R-1', clientId: 'c1', cleanerId: null, mode: 'market', status: 'open', payment: 'authorized', startsAt: at(72).toISOString(), price, bonus: 0, tip: 0, submittedAt: null, reviewDeadline: null, dispute: null, ...o });

  it('applies the accepting cleaner’s commission and resets it when they leave', () => {
    const r = transition(b(), { type: 'accept', commissionPct: 0.05, commissionReason: 'Cliente recurrente' }, cleaner, at(1));
    expect(r.next.price.cleanerPay).toBe(Math.round(price.service * 0.95));
    expect(r.next.price.total).toBe(price.total);
    const c = transition(r.next, { type: 'cancel' }, cleaner, at(2));
    expect(c.next.price.cleanerPay).toBe(price.cleanerPay);
    expect(c.next.price.commissionReason).toBeUndefined();
  });

  it('boosts the bonus near the start, opens unanswered direct requests and refunds when nobody comes', () => {
    expect(dueSystemAction(b(), at(48))).toBeNull();
    expect(dueSystemAction(b(), at(61))).toEqual({ type: 'boost_replacement' });
    const boosted = transition(b(), { type: 'boost_replacement' }, SYSTEM, at(61)).next;
    expect(boosted.bonus).toBe(Math.round(price.cleanerPay * DEFAULT_SETTINGS.replacementBoostBonusPct));
    expect(dueSystemAction(boosted, at(62))).toBeNull(); // only once
    // frequent clients get the guarantee earlier
    expect(dueSystemAction(b({ clientLevel: 'plus' }), at(49))).toEqual({ type: 'boost_replacement' });
    expect(dueSystemAction(b({ clientLevel: 'pro' }), at(37))).toEqual({ type: 'boost_replacement' });
    expect(dueSystemAction(b({ clientLevel: 'pro' }), at(35))).toBeNull();
    expect(() => transition(b(), { type: 'boost_replacement' }, cleaner, at(61))).toThrow();

    const req = b({ status: 'requested', mode: 'direct', cleanerId: 'k1' });
    expect(dueSystemAction(req, at(50))).toBeNull();
    expect(dueSystemAction(req, at(55))).toEqual({ type: 'release_request' });
    const opened = transition(req, { type: 'release_request' }, SYSTEM, at(55));
    expect(opened.next).toMatchObject({ status: 'open', mode: 'market', cleanerId: null });
    expect(opened.effects.notify.map((n) => n.to)).toEqual(['client', 'k1']);

    // boosted jobs can still be taken up to 12 h late; after that the client gets everything back
    expect(dueSystemAction(boosted, at(80))).toBeNull();
    expect(dueSystemAction(boosted, at(84))).toEqual({ type: 'expire_unfilled' });
    const exp = transition(boosted, { type: 'expire_unfilled' }, SYSTEM, at(84));
    expect(exp.next).toMatchObject({ status: 'cancelled', payment: 'voided' });
    expect(exp.effects.payments).toEqual([{ kind: 'void' }]);
    const charged = transition(b({ payment: 'captured' }), { type: 'expire_unfilled' }, SYSTEM, at(72));
    expect(charged.effects.payments).toEqual([{ kind: 'refund', amount: price.total }]);
    // unpaid bookings are not the guarantee's business
    expect(dueSystemAction(b({ payment: 'pending' }), at(90))).toBeNull();
  });
});

describe('same-day payouts', () => {
  it('released before the cutoff: today; after: tomorrow noon (Chile time)', () => {
    // 2026-12-08 is summer time in Chile (UTC−3)
    expect(payoutDueAt(new Date('2026-12-08T14:00:00Z'), 18).toISOString()).toBe('2026-12-09T02:59:00.000Z'); // 11:00 → 23:59
    expect(payoutDueAt(new Date('2026-12-08T22:30:00Z'), 18).toISOString()).toBe('2026-12-09T15:00:00.000Z'); // 19:30 → next day 12:00
    expect(payoutPromise(new Date('2026-12-09T02:59:00Z'), new Date('2026-12-08T14:00:00Z'))).toBe('hoy antes de las 23:59');
    expect(payoutPromise(new Date('2026-12-09T15:00:00Z'), new Date('2026-12-08T22:30:00Z'))).toBe('mañana antes de las 12:00');
  });
});
