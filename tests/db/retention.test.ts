import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { asSuper, asUser, createDb, pgliteSql, signUp, type Db } from './harness';
import { MockProvider } from '../../src/lib/payments/mock';
import { addPhoto, authorizePayment, createBooking, performAction, setTaskDone, systemTick, type Deps } from '../../src/lib/services/bookings';
import { cancelPlan, expirePlans, recordPlanPayment, requestPlan } from '../../src/lib/services/plans';
import { chileToUtc } from '../../src/lib/services/time';

let db: Db;
let deps: Deps;
let clock = Date.now();
let host: string, host2: string, cleaner: string, admin: string, support: string, propId: string, prop2: string;

const chileDate = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(d);
const inDays = (n: number) => chileDate(new Date(Date.now() + n * 864e5));
const q = async <T = any>(sql: string, p: unknown[] = []) => {
  await asSuper(db);
  return (await db.query<T>(sql, p)).rows;
};
const booking = async (id: string) => (await q('select * from public.bookings where id = $1', [id]))[0];
const setClockTo = (d: Date) => (clock = d.getTime());

async function property(owner: string, name: string) {
  await asUser(db, owner);
  const id = (await db.query<{ id: string }>(`insert into public.properties (owner_id, name, comuna, sqm, beds, baths) values ($1, $2, 'Providencia', 55, 1, 1) returning id`, [owner, name])).rows[0].id;
  await db.query(`insert into public.property_access (property_id, address) values ($1, 'Av. Providencia 1234')`, [id]);
  await asSuper(db);
  return id;
}

/** A full job from booking to the host's approval. */
async function completeJob(daysAhead: number, prop = propId, who = cleaner) {
  setClockTo(new Date());
  const b = await createBooking(deps, host, { propertyId: prop, date: inDays(daysAhead), time: '11:00', type: 'turnover' });
  await authorizePayment(deps, host, b.id);
  await performAction(deps, who, b.id, { type: 'accept' });
  const startsAt = chileToUtc(inDays(daysAhead), '11:00');
  setClockTo(new Date(startsAt.getTime() - 20 * 60e3));
  await performAction(deps, who, b.id, { type: 'check_in' });
  for (const t of await q<{ id: string }>('select id from public.booking_tasks where booking_id = $1', [b.id])) await setTaskDone(deps, who, b.id, t.id, true);
  await addPhoto(deps, who, b.id, 'after', `${b.id}/after.jpg`);
  setClockTo(new Date(startsAt.getTime() + 3 * 3600e3));
  await performAction(deps, who, b.id, { type: 'submit' });
  await performAction(deps, host, b.id, { type: 'approve', rating: 5 });
  return b;
}

beforeAll(async () => {
  db = await createDb();
  const provider = new MockProvider();
  deps = { sql: pgliteSql(db), payments: provider, providers: { mock: provider }, now: () => new Date(clock) };
  host = await signUp(db, 'host@x.cl', { role: 'client', full_name: 'Sofía' });
  host2 = await signUp(db, 'host2@x.cl', { role: 'client', full_name: 'Pedro' });
  cleaner = await signUp(db, 'k1@x.cl', { role: 'cleaner', full_name: 'Marta' });
  admin = await signUp(db, 'adm@x.cl');
  support = await signUp(db, 'sup@x.cl');
  await q(`update public.profiles set role = 'admin' where id = $1`, [admin]);
  await q(`update public.profiles set role = 'support' where id = $1`, [support]);
  await q(`update public.cleaner_profiles set verification_status = 'verified', comunas = '{Providencia}' where user_id = $1`, [cleaner]);
  propId = await property(host, 'Depto');
  prop2 = await property(host, 'Loft');
});

describe('loyalty commission and same-day payouts', () => {
  it('a cleaner who keeps working with the same host pays less commission; the host pays the same', async () => {
    const first = await completeJob(2);
    expect((await booking(first.id)).cleaner_pay).toBe(first.price.cleanerPay);
    // the release notification states when the money arrives
    const [note] = await q<{ text: string }>(`select text from public.notifications where user_id = $1 and booking_id = $2 and text like 'Tu pago%'`, [cleaner, first.id]);
    expect(note.text).toMatch(/Te lo transferimos (hoy|mañana) antes de las \d\d:\d\d\./);

    await completeJob(3);
    await completeJob(4);
    const fourth = await completeJob(5);
    const row = await booking(fourth.id);
    expect(row.total).toBe(fourth.price.total);
    expect(row.price).toMatchObject({ commissionPct: 0.05, listCommissionPct: 0.1, commissionReason: 'Cliente recurrente' });
    expect(row.cleaner_pay).toBe(Math.round(fourth.price.service * 0.95));
    const [payout] = await q<{ amount: number }>(`select amount from public.payment_ops where booking_id = $1 and op = 'payout'`, [fourth.id]);
    expect(payout.amount).toBe(row.cleaner_pay);
    const ledger = await q<{ type: string; amount: number }>('select type, amount from public.ledger_entries where booking_id = $1', [fourth.id]);
    const sum = (t: string) => ledger.filter((l) => l.type === t).reduce((a, l) => a + l.amount, 0);
    expect(sum('client_charge')).toBe(sum('cleaner_payout') + sum('platform_revenue'));
  });
});

describe('monthly plan per property', () => {
  it('pending until an admin records the transfer; then bookings pay no client fee', async () => {
    const plan = await requestPlan(deps, host, prop2);
    expect(plan).toMatchObject({ status: 'pending', monthly_price: 9990 });
    await expect(requestPlan(deps, host, prop2)).rejects.toThrow(/Ya solicitaste/);
    await expect(requestPlan(deps, host2, prop2)).rejects.toThrow(/no encontrada/);
    await asUser(db, host2);
    expect((await db.query('select id from public.property_plans')).rows).toHaveLength(0); // RLS
    await expect(db.query(`update public.property_plans set status = 'active'`)).rejects.toThrow();
    await asSuper(db);

    setClockTo(new Date());
    const before = await createBooking(deps, host, { propertyId: prop2, date: inDays(6), time: '10:00', type: 'turnover' });
    expect(before.price.fee).toBeGreaterThan(0);

    await expect(recordPlanPayment(deps, support, plan.id, 'TRF-9')).rejects.toThrow(/administradores/);
    const end = await recordPlanPayment(deps, admin, plan.id, 'TRF-9');
    expect(Math.round((end.getTime() - clock) / 864e5)).toBe(30);
    const covered = await createBooking(deps, host, { propertyId: prop2, date: inDays(6), time: '15:00', type: 'turnover' });
    expect(covered.price).toMatchObject({ fee: 0, planCovered: true });
    expect(covered.price.total).toBe(covered.price.service);
    // beyond the paid period the fee applies again
    const later = await createBooking(deps, host, { propertyId: prop2, date: inDays(40), time: '10:00', type: 'turnover' });
    expect(later.price.fee).toBeGreaterThan(0);

    // renewal extends from the current end, not from today
    const end2 = await recordPlanPayment(deps, admin, plan.id, 'TRF-10');
    expect(end2.getTime() - end.getTime()).toBe(30 * 864e5);
    expect(await q('select amount from public.plan_payments where plan_id = $1', [plan.id])).toHaveLength(2);
  });

  it('reminds before the period ends, and expires plans that were not renewed', async () => {
    const plan = await requestPlan(deps, host, propId);
    setClockTo(new Date());
    await recordPlanPayment(deps, admin, plan.id, 'TRF-11');
    expect(await expirePlans(deps.sql, new Date(clock + 26 * 864e5))).toEqual({ expired: 0, reminded: 1 });
    expect(await expirePlans(deps.sql, new Date(clock + 27 * 864e5))).toEqual({ expired: 0, reminded: 0 }); // once
    expect((await q(`select count(*)::int n from public.notifications where user_id = $1 and text like '%vence el%'`, [host]))[0].n).toBe(1);
    await expirePlans(deps.sql, new Date(clock + 31 * 864e5));
    expect((await q('select status from public.property_plans where id = $1', [plan.id]))[0].status).toBe('expired');
  });

  it('the host can withdraw a request or stop renewing', async () => {
    const other = await property(host2, 'Casa');
    const p = await requestPlan(deps, host2, other);
    await expect(cancelPlan(deps, host, p.id)).rejects.toThrow();
    expect(await cancelPlan(deps, host2, p.id)).toBe('cancelled');
    const p2 = await requestPlan(deps, host2, other);
    await recordPlanPayment(deps, admin, p2.id, 'TRF-12');
    expect(await cancelPlan(deps, host2, p2.id)).toBe('ends_at_period_end');
    expect((await q('select status, cancel_at_period_end from public.property_plans where id = $1', [p2.id]))[0]).toEqual({ status: 'active', cancel_at_period_end: true });
  });
});

describe('replacement guarantee (cron)', () => {
  it('boosts the bonus and alerts staff when nobody takes a paid job, then refunds 100% if nobody comes', async () => {
    setClockTo(new Date());
    const b = await createBooking(deps, host2, { propertyId: (await q<{ id: string }>(`select id from public.properties where name = 'Casa'`))[0].id, date: inDays(3), time: '09:00', type: 'turnover' });
    await authorizePayment(deps, host2, b.id);
    const startsAt = chileToUtc(inDays(3), '09:00');

    setClockTo(new Date(startsAt.getTime() - 10 * 3600e3));
    expect((await systemTick(deps)).replacements).toBe(1);
    let row = await booking(b.id);
    expect(row.bonus).toBe(Math.round(row.cleaner_pay * 0.25));
    expect(await q(`select 1 from public.notifications where user_id = $1 and booking_id = $2 and text like 'Turno urgente%'`, [cleaner, b.id])).toHaveLength(1);
    expect(await q(`select 1 from public.notifications where user_id = $1 and text like '%sin limpiador%'`, [admin])).not.toHaveLength(0);
    expect((await systemTick(deps)).replacements).toBe(0);

    setClockTo(new Date(startsAt.getTime() + 13 * 3600e3));
    await systemTick(deps);
    row = await booking(b.id);
    expect(row).toMatchObject({ status: 'cancelled', payment_state: 'voided' });
    expect(await q(`select 1 from public.notifications where user_id = $1 and booking_id = $2 and text like 'No logramos asignar%'`, [host2, b.id])).toHaveLength(1);
  });
});
