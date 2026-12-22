import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { asSuper, asUser, createDb, pgliteSql, signUp, type Db } from './harness';
import { CONDUCT_VERSION } from '../../src/core/conduct';
import { MockProvider } from '../../src/lib/payments/mock';
import { addPhoto, authorizePayment, createBooking, performAction, setTaskDone, systemTick, type Deps } from '../../src/lib/services/bookings';
import { TransferProvider } from '../../src/lib/payments/transfer';
import { setPrepay } from '../../src/lib/services/clients';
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
  await addPhoto(deps, who, b.id, 'before', `${b.id}/before.jpg`);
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
  deps = { sql: pgliteSql(db), payments: provider, providers: { mock: provider, transfer: new TransferProvider() }, now: () => new Date(clock) };
  host = await signUp(db, 'host@x.cl', { role: 'client', full_name: 'Sofía' });
  host2 = await signUp(db, 'host2@x.cl', { role: 'client', full_name: 'Pedro' });
  cleaner = await signUp(db, 'k1@x.cl', { role: 'cleaner', full_name: 'Marta' });
  admin = await signUp(db, 'adm@x.cl');
  support = await signUp(db, 'sup@x.cl');
  await q(`update public.profiles set role = 'admin' where id = $1`, [admin]);
  await q(`update public.profiles set role = 'support' where id = $1`, [support]);
  await q(`update public.cleaner_profiles set verification_status = 'verified', conduct_version = '${CONDUCT_VERSION}', comunas = '{Providencia}' where user_id = $1`, [cleaner]);
  propId = await property(host, 'Depto');
  prop2 = await property(host, 'Loft');
  await db.query(`update public.platform_settings set settings = '{"transferPayments": true}'`); // off by default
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

describe('client levels and prepay', () => {
  it('a host who books often moves up to Plus with a thank-you, and new bookings carry the level', async () => {
    // the first describe completed 4 turns for `host`
    expect((await q('select client_level from public.profiles where id = $1', [host]))[0].client_level).toBe('plus');
    const gifts = await q<{ text: string }>(`select text from public.notifications where user_id = $1 and text like '🎁%'`, [host]);
    expect(gifts).toHaveLength(1);
    expect(gifts[0].text).toMatch(/limpiadora fija/);
    setClockTo(new Date());
    const b = await createBooking(deps, host, { propertyId: prop2, date: inDays(6), time: '10:00', type: 'turnover' });
    expect((await booking(b.id)).client_level).toBe('plus');
    // clients cannot give themselves a level or prepay
    await asUser(db, host);
    await expect(db.query(`update public.profiles set client_level = 'pro' where id = $1`, [host])).rejects.toThrow();
    await expect(db.query(`update public.profiles set prepay_enabled = true where id = $1`, [host])).rejects.toThrow();
    await asSuper(db);
  });

  it('only admin-enabled accounts get the prepay fee, and only when paying by transfer', async () => {
    setClockTo(new Date());
    const b = await createBooking(deps, host2, { propertyId: (await property(host2, 'Oficina')), date: inDays(4), time: '10:00', type: 'turnover' });
    await authorizePayment(deps, host2, b.id, undefined, 'transfer');
    expect((await booking(b.id)).total).toBe(b.price.total); // not enabled: list price

    await expect(setPrepay(deps, support, 'host2@x.cl', true)).rejects.toThrow(/administradores/);
    await setPrepay(deps, admin, 'host2@x.cl', true);
    expect((await q('select client_level, prepay_enabled from public.profiles where id = $1', [host2]))[0]).toEqual({ client_level: 'plus', prepay_enabled: true });

    const c = await createBooking(deps, host2, { propertyId: (await q<{ id: string }>(`select id from public.properties where name = 'Oficina'`))[0].id, date: inDays(5), time: '10:00', type: 'turnover' });
    await authorizePayment(deps, host2, c.id, undefined, 'transfer');
    let row = await booking(c.id);
    expect(row.price).toMatchObject({ feePct: 0.07, prepay: true });
    expect(row.total).toBe(c.price.service + Math.round(c.price.service * 0.07));
    expect((await q(`select amount from public.payments where booking_id = $1 and state = 'pending'`, [c.id]))[0].amount).toBe(row.total);
    // switching to card goes back to the list fee
    await authorizePayment(deps, host2, c.id);
    row = await booking(c.id);
    expect(row.total).toBe(c.price.total);
    expect(row.price.feePct).toBe(0.1);
  });
});

describe('replacement guarantee (cron)', () => {
  it('boosts the bonus and alerts staff when nobody takes a paid job, then refunds 100% if nobody comes', async () => {
    setClockTo(new Date());
    const casa = await property(host2, 'Casa');
    const b = await createBooking(deps, host2, { propertyId: casa, date: inDays(2), time: '09:00', type: 'turnover' });
    await authorizePayment(deps, host2, b.id);
    const startsAt = chileToUtc(inDays(2), '09:00');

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
