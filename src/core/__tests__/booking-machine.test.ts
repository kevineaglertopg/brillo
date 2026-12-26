import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  DomainError,
  SYSTEM,
  computeSettlement,
  dueSystemAction,
  quote,
  transition,
  type Actor,
  type BookingAction,
  type BookingState,
  type Effects,
} from '..';

const T0 = new Date('2026-12-01T10:00:00Z');
const at = (h: number) => new Date(T0.getTime() + h * 3_600_000);

const client: Actor = { id: 'c1', role: 'client' };
const otherClient: Actor = { id: 'c2', role: 'client' };
const cleaner: Actor = { id: 'k1', role: 'cleaner', verified: true };
const cleaner2: Actor = { id: 'k2', role: 'cleaner', verified: true };
const unverified: Actor = { id: 'k3', role: 'cleaner', verified: false };
const support: Actor = { id: 's1', role: 'support' };

function booking(over: Partial<BookingState> = {}): BookingState {
  const price = quote({ property: { sqm: 55, beds: 1, baths: 1 }, type: 'turnover', extras: [], equipmentBy: 'client', mode: 'market', recurrence: 'none', startsAt: at(72), now: T0 });
  return { id: 'R-1', clientId: 'c1', cleanerId: null, mode: 'market', status: 'open', payment: 'authorized', startsAt: at(72).toISOString(), price, bonus: 0, tip: 0, submittedAt: null, reviewDeadline: null, dispute: null, ...over };
}

/** Run a sequence of actions, returning the final state and all effects. */
function run(b: BookingState, steps: [BookingAction, Actor, number][]) {
  const all: Effects[] = [];
  for (const [a, who, h] of steps) {
    const r = transition(b, a, who, at(h));
    b = r.next;
    all.push(r.effects);
  }
  return { b, fx: all };
}

const evidence = { tasksDone: 10, tasksTotal: 10, afterPhotos: 2 };
const toSubmitted: [BookingAction, Actor, number][] = [
  [{ type: 'accept' }, cleaner, 1],
  [{ type: 'check_in' }, cleaner, 71.5],
  [{ type: 'submit', evidence }, cleaner, 74],
];

function balance(fx: Effects[]) {
  const sum = (t: string) => fx.flatMap((f) => f.ledger).filter((l) => l.type === t).reduce((a, l) => a + l.amount, 0);
  return {
    charged: sum('client_charge') - sum('client_refund'),
    distributed: sum('cleaner_payout') + sum('platform_revenue') - sum('platform_bonus_cost'),
  };
}

const expectErr = (fn: () => unknown, code: DomainError['code']) => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(DomainError);
    expect((e as DomainError).code).toBe(code);
    return;
  }
  throw new Error('expected DomainError ' + code);
};

describe('happy path', () => {
  it('accept → check-in → submit → approve captures and pays out', () => {
    const { b, fx } = run(booking(), [...toSubmitted, [{ type: 'approve', rating: 5, tip: 2000 }, client, 75]]);
    expect(b.status).toBe('completed');
    expect(b.payment).toBe('captured');
    const payments = fx.flatMap((f) => f.payments);
    expect(payments).toEqual([{ kind: 'capture', amount: b.price.total }, { kind: 'charge_tip', amount: 2000 }]);
    const payout = fx.flatMap((f) => f.ledger).find((l) => l.type === 'cleaner_payout')!;
    expect(payout.amount).toBe(b.price.cleanerPay);
    const { charged, distributed } = balance(fx);
    expect(charged).toBe(distributed);
  });

  it('sets a review deadline on submit and auto-releases after it', () => {
    const { b } = run(booking(), toSubmitted);
    expect(b.reviewDeadline).toBe(at(74 + DEFAULT_SETTINGS.reviewHours).toISOString());
    expect(dueSystemAction(b, at(80))).toBeNull();
    expect(dueSystemAction(b, at(98))).toEqual({ type: 'auto_release' });
    expectErr(() => transition(b, { type: 'auto_release' }, SYSTEM, at(80)), 'too_early');
    expectErr(() => transition(b, { type: 'auto_release' }, client, at(99)), 'forbidden');
    const r = transition(b, { type: 'auto_release' }, SYSTEM, at(99));
    expect(r.next.status).toBe('completed');
    expect(r.effects.payments).toEqual([{ kind: 'capture', amount: b.price.total }]);
  });
});

describe('permissions and guards', () => {
  it('unverified cleaners cannot accept', () => {
    expectErr(() => transition(booking(), { type: 'accept' }, unverified, at(1)), 'forbidden');
  });
  it('clients cannot accept and strangers cannot approve', () => {
    expectErr(() => transition(booking(), { type: 'accept' }, client, at(1)), 'forbidden');
    const { b } = run(booking(), toSubmitted);
    expectErr(() => transition(b, { type: 'approve' }, otherClient, at(75)), 'forbidden');
    expectErr(() => transition(b, { type: 'approve' }, cleaner, at(75)), 'forbidden');
  });
  it('direct requests can only be taken by the requested cleaner', () => {
    const b = booking({ status: 'requested', cleanerId: 'k1', mode: 'direct' });
    expectErr(() => transition(b, { type: 'accept' }, cleaner2, at(1)), 'forbidden');
    expect(transition(b, { type: 'accept' }, cleaner, at(1)).next.status).toBe('accepted');
    const declined = transition(b, { type: 'decline' }, cleaner, at(1)).next;
    expect(declined).toMatchObject({ status: 'open', cleanerId: null, mode: 'market' });
  });
  it('BYOC cleaners only see their host', () => {
    const invited: Actor = { id: 'k9', role: 'cleaner', verified: true, invitedBy: 'someone-else' };
    expectErr(() => transition(booking(), { type: 'accept' }, invited, at(1)), 'forbidden');
  });
  it('blocks schedule conflicts', () => {
    expectErr(() => transition(booking(), { type: 'accept', hasScheduleConflict: true }, cleaner, at(1)), 'conflict');
  });
  it('check-in is not allowed too early or without a held payment', () => {
    const accepted = run(booking(), [[{ type: 'accept' }, cleaner, 1]]).b;
    expectErr(() => transition(accepted, { type: 'check_in' }, cleaner, at(60)), 'too_early');
    expectErr(() => transition({ ...accepted, payment: 'pending' }, { type: 'check_in' }, cleaner, at(71.5)), 'invalid_state');
  });
  it('submit requires a complete checklist and photos', () => {
    const inProg = run(booking(), toSubmitted.slice(0, 2)).b;
    expectErr(() => transition(inProg, { type: 'submit', evidence: { ...evidence, tasksDone: 9 } }, cleaner, at(74)), 'invalid_input');
    expectErr(() => transition(inProg, { type: 'submit', evidence: { ...evidence, afterPhotos: 0 } }, cleaner, at(74)), 'invalid_input');
  });
  it('cannot dispute after the review window', () => {
    const { b } = run(booking(), toSubmitted);
    expectErr(() => transition(b, { type: 'open_dispute', reason: 'quality', detail: 'El baño quedó sucio', refundPct: 50 }, client, at(99)), 'too_late');
  });
});

describe('disputes', () => {
  const dispute: [BookingAction, Actor, number] = [{ type: 'open_dispute', reason: 'incomplete', detail: 'El baño quedó con polvo', refundPct: 60 }, client, 76];

  it('a missing item goes straight to Support: no negotiation, payment stays held', () => {
    const { b, fx } = run(booking(), [...toSubmitted, [{ type: 'open_dispute', reason: 'missing_item', detail: 'Falta un reloj del velador', refundPct: 100 }, client, 76]]);
    expect(b.status).toBe('disputed');
    expect(b.dispute).toMatchObject({ reason: 'missing_item', escalated: true });
    expect(b.payment).toBe('authorized');
    expect(fx.at(-1)!.notify.some((n) => n.to === 'staff' && n.text.startsWith('URGENTE'))).toBe(true);
    expectErr(() => transition(b, { type: 'propose', refundPct: 10 }, cleaner, at(77)), 'forbidden');
    expect(dueSystemAction(b, at(200), DEFAULT_SETTINGS)).toBeNull();
  });

  it('settles by agreement after a counter-proposal', () => {
    const { b, fx } = run(booking(), [
      ...toSubmitted,
      dispute,
      [{ type: 'propose', refundPct: 20 }, cleaner, 77],
      [{ type: 'accept_proposal' }, client, 78],
    ]);
    expect(b.status).toBe('completed');
    expect(b.dispute?.resolution).toMatchObject({ how: 'agreement', refundPct: 20 });
    const s = computeSettlement(b, 20);
    expect(fx.flatMap((f) => f.payments)).toEqual([{ kind: 'capture', amount: s.captured }]);
    expect(b.payment).toBe('partially_refunded');
    const { charged, distributed } = balance(fx);
    expect(charged).toBe(distributed);
  });

  it('a party cannot accept its own proposal', () => {
    const { b } = run(booking(), [...toSubmitted, dispute]);
    expectErr(() => transition(b, { type: 'accept_proposal' }, client, at(77)), 'forbidden');
  });

  it('a 100% refund voids the authorization; quality issues are left to ratings, not incidents', () => {
    const { b, fx } = run(booking(), [
      ...toSubmitted,
      dispute,
      [{ type: 'escalate' }, cleaner, 77],
      [{ type: 'resolve', refundPct: 100, note: 'Las fotos muestran que no se limpió el baño.' }, support, 80],
    ]);
    expect(b.status).toBe('refunded');
    expect(b.payment).toBe('voided');
    expect(fx.at(-1)!.payments).toEqual([{ kind: 'void' }]);
    expect(fx.at(-1)!.incident).toBeUndefined();
  });

  it('negotiation is frozen once escalated, and only staff resolve', () => {
    const { b } = run(booking(), [...toSubmitted, dispute, [{ type: 'escalate' }, client, 77]]);
    expectErr(() => transition(b, { type: 'propose', refundPct: 10 }, cleaner, at(78)), 'forbidden');
    expectErr(() => transition(b, { type: 'resolve', refundPct: 10, note: 'decisión arbitraria' }, client, at(78)), 'forbidden');
  });

  it('auto-escalates when there is no agreement', () => {
    const { b } = run(booking(), [...toSubmitted, dispute]);
    expect(dueSystemAction(b, at(100))).toBeNull();
    expect(dueSystemAction(b, at(76 + 48))).toEqual({ type: 'escalate' });
    expect(transition(b, { type: 'escalate' }, SYSTEM, at(124)).next.dispute?.escalated).toBe(true);
  });

  it('support can reassign a failed job with a bonus funded by the platform', () => {
    const { b } = run(booking(), [...toSubmitted, dispute, [{ type: 'reassign', note: 'No se presentó' }, support, 77]]);
    expect(b).toMatchObject({ status: 'open', cleanerId: null, dispute: null });
    expect(b.bonus).toBe(Math.round(b.price.cleanerPay * 0.15));
    expect(run(booking(), [...toSubmitted, dispute, [{ type: 'reassign', note: 'No se presentó' }, support, 77]]).fx.at(-1)!.incident).toEqual({ cleanerId: 'k1', kind: 'no_show' });
    const done = run(b, [
      [{ type: 'accept' }, cleaner2, 78],
      [{ type: 'check_in' }, cleaner2, 79],
      [{ type: 'submit', evidence }, cleaner2, 81],
      [{ type: 'approve' }, client, 82],
    ]);
    const payout = done.fx.flatMap((f) => f.ledger).find((l) => l.type === 'cleaner_payout')!;
    expect(payout.amount).toBe(b.price.cleanerPay + b.bonus);
    const { charged, distributed } = balance(done.fx);
    expect(charged).toBe(distributed);
  });
});

describe('cancellations', () => {
  it('free cancellation voids the hold', () => {
    const r = transition(booking({ status: 'accepted', cleanerId: 'k1' }), { type: 'cancel' }, client, at(1));
    expect(r.next).toMatchObject({ status: 'cancelled', payment: 'voided' });
    expect(r.effects.payments).toEqual([{ kind: 'void' }]);
  });

  it('late client cancellation compensates the cleaner', () => {
    const b = booking({ status: 'accepted', cleanerId: 'k1' });
    const r = transition(b, { type: 'cancel' }, client, at(60)); // 12h before
    expect(r.next.status).toBe('cancelled');
    const payout = r.effects.ledger.find((l) => l.type === 'cleaner_payout')!;
    expect(payout.amount).toBe(Math.round(b.price.cleanerPay * 0.5));
    expect(r.effects.payments).toEqual([{ kind: 'capture', amount: b.price.total - Math.round(b.price.total * 0.5) }]);
  });

  it('late cleaner cancellation re-posts the job with a bonus and a penalty', () => {
    const b = booking({ status: 'accepted', cleanerId: 'k1' });
    const r = transition(b, { type: 'cancel' }, cleaner, at(60));
    expect(r.next).toMatchObject({ status: 'open', cleanerId: null });
    expect(r.next.bonus).toBeGreaterThan(0);
    expect(r.effects.incident).toEqual({ cleanerId: 'k1', kind: 'late_cancel' });
    expect(r.effects.payments).toEqual([]);
  });

  it('early cleaner cancellations are free and leave no incident', () => {
    const r = transition(booking({ status: 'accepted', cleanerId: 'k1' }), { type: 'cancel' }, cleaner, at(1));
    expect(r.next).toMatchObject({ status: 'open', cleanerId: null, bonus: 0 });
    expect(r.effects.incident).toBeUndefined();
  });

  it('cannot cancel once the work started', () => {
    const { b } = run(booking(), toSubmitted.slice(0, 2));
    expectErr(() => transition(b, { type: 'cancel' }, client, at(72)), 'invalid_state');
  });
});

describe('settlement invariant', () => {
  it('money always balances for every refund % and bonus', () => {
    for (let i = 0; i < 500; i++) {
      const b = booking({ bonus: Math.floor(Math.random() * 5000) });
      b.price = { ...b.price, total: 5000 + Math.floor(Math.random() * 200000) };
      b.price.cleanerPay = Math.floor(b.price.total * (0.6 + Math.random() * 0.35));
      const pct = Math.floor(Math.random() * 101);
      const s = computeSettlement(b, pct);
      expect(s.captured + s.refund).toBe(s.total);
      expect(s.cleanerPayout + s.platformNet).toBe(s.captured);
      expect(s.refund).toBeGreaterThanOrEqual(0);
      expect(s.cleanerPayout).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('no-shows and unfinished cleanings', () => {
  const accepted: [BookingAction, Actor, number][] = [[{ type: 'accept' }, cleaner, 1]];

  it('the client can ask for another cleaner 30 min after the start, with a bonus and an incident', () => {
    const { b } = run(booking(), accepted);
    expectErr(() => transition(b, { type: 'report_no_show' }, client, at(72.4)), 'too_early');
    expectErr(() => transition(b, { type: 'report_no_show' }, cleaner, at(73)), 'forbidden');
    expectErr(() => transition(b, { type: 'report_no_show', arrived: true }, client, at(73)), 'invalid_state');
    const r = transition(b, { type: 'report_no_show' }, client, at(72.5));
    expect(r.next).toMatchObject({ status: 'open', cleanerId: null, payment: 'authorized' });
    expect(r.next.bonus).toBeGreaterThan(0);
    expect(r.effects.incident).toEqual({ cleanerId: 'k1', kind: 'no_show' });
    expect(transition(r.next, { type: 'accept' }, cleaner2, at(74)).next.cleanerId).toBe('k2');
    expect(dueSystemAction(r.next, at(72 + 12))).toEqual({ type: 'expire_unfilled' });
  });

  it('cancelling after a no-show is free; before that, or if the cleaner was there, the late fee applies', () => {
    const { b } = run(booking(), accepted);
    const free = transition(b, { type: 'cancel' }, client, at(72.5));
    expect(free.next).toMatchObject({ status: 'cancelled', payment: 'voided' });
    expect(free.effects.incident?.kind).toBe('no_show');
    expect(transition(b, { type: 'cancel' }, client, at(72.4)).next.payment).toBe('partially_refunded');
    expect(transition(b, { type: 'cancel', arrived: true }, client, at(73)).next.payment).toBe('partially_refunded');
  });

  it('a cleaning that is never submitted can be disputed 2 h after it should have ended', () => {
    const { b } = run(booking(), [...accepted, [{ type: 'check_in' }, cleaner, 71.5]]);
    const claim: BookingAction = { type: 'open_dispute', reason: 'late', detail: 'Se fue sin terminar', refundPct: 100 };
    const end = 72 + b.price.durationHours;
    expectErr(() => transition(b, claim, client, at(end + 1.9)), 'too_early');
    const r = transition(b, claim, client, at(end + 2));
    expect(r.next.status).toBe('disputed');
    expect(transition(r.next, { type: 'accept_proposal' }, cleaner, at(end + 3)).next).toMatchObject({ status: 'refunded', payment: 'voided' });
    // a replacement who arrived late gets their full time
    expectErr(() => transition({ ...b, checkedInAt: at(80).toISOString() }, claim, client, at(end + 2)), 'too_early');
  });

  it('Support can cancel at any moment at no cost and the client is told', () => {
    const { b } = run(booking(), accepted);
    const r = transition(b, { type: 'cancel' }, support, at(71));
    expect(r.next).toMatchObject({ status: 'cancelled', payment: 'voided' });
    expect(r.effects.notify.map((n) => n.to).sort()).toEqual(['cleaner', 'client']);
  });
});
