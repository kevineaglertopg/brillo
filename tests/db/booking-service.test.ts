import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { asSuper, asUser, createDb, pgliteSql, signUp, type Db } from './harness';
import { CONDUCT_VERSION } from '../../src/core/conduct';
import { MockProvider } from '../../src/lib/payments/mock';
import { TransferProvider } from '../../src/lib/payments/transfer';
import {
  addPhoto,
  authorizePayment,
  confirmTransfer,
  excuseIncident,
  markRefundsDone,
  createBooking,
  markPayoutsPaid,
  performAction,
  processPaymentOps,
  setTaskDone,
  systemTick,
  type Deps,
} from '../../src/lib/services/bookings';
import { chileToUtc } from '../../src/lib/services/time';

let db: Db;
let deps: Deps;
let provider: MockProvider;
let clock = Date.now();
let host: string, cleaner: string, cleaner2: string, support: string, admin: string, propId: string;

const chileDate = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(d);
const inDays = (n: number) => chileDate(new Date(Date.now() + n * 864e5));
const q = async <T = any>(sql: string, p: unknown[] = []) => {
  await asSuper(db);
  return (await db.query<T>(sql, p)).rows;
};
const booking = async (id: string) => (await q('select * from public.bookings where id = $1', [id]))[0];
const setClockTo = (d: Date) => (clock = d.getTime());

beforeAll(async () => {
  db = await createDb();
  provider = new MockProvider();
  deps = { sql: pgliteSql(db), payments: provider, providers: { mock: provider, transfer: new TransferProvider() }, now: () => new Date(clock) };

  host = await signUp(db, 'host@x.cl', { role: 'client', full_name: 'Sofía' });
  cleaner = await signUp(db, 'k1@x.cl', { role: 'cleaner', full_name: 'Marta' });
  cleaner2 = await signUp(db, 'k2@x.cl', { role: 'cleaner', full_name: 'Camila' });
  support = await signUp(db, 'sup@x.cl');
  admin = await signUp(db, 'adm@x.cl');
  await q(`update public.profiles set role = 'support' where id = $1`, [support]);
  await q(`update public.profiles set role = 'admin' where id = $1`, [admin]);
  await q(`update public.cleaner_profiles set verification_status = 'verified', conduct_version = '${CONDUCT_VERSION}', comunas = '{Providencia}' where user_id = any($1::uuid[])`, [[cleaner, cleaner2]]);

  await asUser(db, host);
  propId = (await db.query<{ id: string }>(`insert into public.properties (owner_id, name, comuna, sqm, beds, baths) values ($1, 'Depto', 'Providencia', 55, 1, 1) returning id`, [host])).rows[0].id;
  await db.query(`insert into public.property_access (property_id, address, instructions) values ($1, 'Av. Providencia 1234', 'Código 4821')`, [propId]);
  await asSuper(db);
  await db.query(`update public.platform_settings set settings = '{"transferPayments": true}'`); // off by default
});

/** Create + pay + accept + check in + complete checklist + photo + submit. */
async function readyForReview(daysAhead = 2, who = cleaner) {
  setClockTo(new Date());
  const b = await createBooking(deps, host, { propertyId: propId, date: inDays(daysAhead), time: '11:00', type: 'turnover', extras: ['sheets'] });
  await authorizePayment(deps, host, b.id);
  await performAction(deps, who, b.id, { type: 'accept' });
  const startsAt = chileToUtc(inDays(daysAhead), '11:00');
  setClockTo(new Date(startsAt.getTime() - 20 * 60e3));
  await addPhoto(deps, who, b.id, 'before', `${b.id}/before.jpg`);
  await performAction(deps, who, b.id, { type: 'check_in' });
  for (const t of await q<{ id: string }>('select id from public.booking_tasks where booking_id = $1', [b.id])) await setTaskDone(deps, who, b.id, t.id, true);
  await addPhoto(deps, who, b.id, 'after', `${b.id}/after-1.jpg`);
  setClockTo(new Date(startsAt.getTime() + 3 * 3600e3));
  await performAction(deps, who, b.id, { type: 'submit' });
  return b;
}

describe('booking lifecycle with escrow', () => {
  it('unpaid bookings are invisible to cleaners; paying publishes them', async () => {
    const b = await createBooking(deps, host, { propertyId: propId, date: inDays(2), time: '11:00', type: 'turnover' });
    expect((await booking(b.id)).payment_state).toBe('pending');
    await asUser(db, cleaner);
    expect((await db.query('select id from public.bookings where id = $1', [b.id])).rows).toHaveLength(0);

    await authorizePayment(deps, host, b.id);
    expect(provider.calls.at(-1)).toBe(`authorize:${b.price.total}:hold`);
    await asUser(db, cleaner);
    expect((await db.query('select id from public.bookings where id = $1', [b.id])).rows).toHaveLength(1);
    const notes = await q('select * from public.notifications where user_id = $1 and booking_id = $2', [cleaner, b.id]);
    expect(notes).toHaveLength(1);

    await expect(authorizePayment(deps, host, b.id)).rejects.toThrow(/ya tiene su pago/);
  });

  it('happy path: approve captures, tips, and queues payouts for the transfer batch', async () => {
    const b = await readyForReview();
    const row = await booking(b.id);
    expect(row.status).toBe('submitted');
    await expect(performAction(deps, cleaner2, b.id, { type: 'approve' })).rejects.toThrow();

    await performAction(deps, host, b.id, { type: 'approve', rating: 5, comment: 'Impecable', tip: 2000 });
    const done = await booking(b.id);
    expect(done.status).toBe('completed');
    const ops = await q<{ op: string; status: string; amount: number }>('select op, status, amount from public.payment_ops where booking_id = $1 order by created_at, op', [b.id]);
    expect(ops.find((o) => o.op === 'capture')).toMatchObject({ status: 'succeeded', amount: b.price.total });
    expect(ops.find((o) => o.op === 'charge_tip')).toMatchObject({ status: 'succeeded', amount: 2000 });
    const payouts = ops.filter((o) => o.op === 'payout');
    expect(payouts.map((p) => p.amount).sort((a, z) => a - z)).toEqual([2000, b.price.cleanerPay]);
    expect(payouts.every((p) => p.status === 'pending')).toBe(true);
    expect((await q(`select state from public.payments where booking_id = $1`, [b.id]))[0].state).toBe('captured');
    expect((await q(`select rating_avg from public.cleaner_profiles where user_id = $1`, [cleaner]))[0].rating_avg).toBe('5.00');

    const ids = (await q<{ id: string }>(`select id from public.payment_ops where booking_id = $1 and op = 'payout'`, [b.id])).map((r) => r.id);
    await expect(markPayoutsPaid(deps, support, ids, 'TRF-1')).rejects.toThrow(/administradores/);
    expect(await markPayoutsPaid(deps, admin, ids, 'TRF-1')).toBe(2);
  });

  it('dispute → counter-proposal ignored → auto-escalation → support decides a partial refund', async () => {
    const b = await readyForReview(2);
    await performAction(deps, host, b.id, { type: 'open_dispute', reason: 'incomplete', detail: 'El baño quedó con polvo y sin toallas', refundPct: 60 });
    await performAction(deps, cleaner, b.id, { type: 'propose', refundPct: 10, message: 'Repuse las toallas, ver foto' });
    let row = await booking(b.id);
    expect(row.dispute.proposal).toEqual({ by: 'cleaner', refundPct: 10 });
    expect(row.payment_state).toBe('authorized'); // still held

    setClockTo(new Date(clock + 49 * 3600e3));
    const tick = await systemTick(deps);
    expect(tick.escalated).toBeGreaterThanOrEqual(1);
    row = await booking(b.id);
    expect(row.dispute.escalated).toBe(true);
    await expect(performAction(deps, cleaner, b.id, { type: 'propose', refundPct: 5 })).rejects.toThrow(/Soporte/);

    await performAction(deps, support, b.id, { type: 'resolve', refundPct: 30, note: 'Las fotos confirman el baño incompleto.' });
    row = await booking(b.id);
    expect(row.status).toBe('completed');
    const refund = Math.round(b.price.total * 0.3);
    expect(provider.calls).toContain(`capture:${b.price.total - refund}`);
    const ledger = await q<{ type: string; s: number }>('select type, sum(amount)::int s from public.ledger_entries where booking_id = $1 group by type', [b.id]);
    const m = Object.fromEntries(ledger.map((l) => [l.type, l.s]));
    expect(m.client_charge - m.client_refund).toBe(m.cleaner_payout + (m.platform_revenue ?? 0) - (m.platform_bonus_cost ?? 0));
    const thread = await q('select kind from public.dispute_messages where booking_id = $1 order by id', [b.id]);
    expect(thread.map((t) => t.kind)).toEqual(['proposal', 'proposal', 'resolution']);
    expect((await q('select count(*)::int n from public.audit_log'))[0].n).toBeGreaterThan(0);
  });

  it('auto-releases the payment when the client does not respond', async () => {
    const b = await readyForReview(4, cleaner2);
    setClockTo(new Date(clock + 25 * 3600e3));
    const out = await systemTick(deps);
    expect(out.released).toBeGreaterThanOrEqual(1);
    expect((await booking(b.id)).status).toBe('completed');
  });

  it('retries PSP failures from the outbox without double-capturing', async () => {
    const b = await readyForReview(2, cleaner2);
    provider.failNext = 1;
    await performAction(deps, host, b.id, { type: 'approve' });
    let [op] = await q(`select * from public.payment_ops where booking_id = $1 and op = 'capture'`, [b.id]);
    expect(op).toMatchObject({ status: 'pending', attempts: 1 });
    expect(op.last_error).toMatch(/no disponible/);
    await q(`update public.payment_ops set updated_at = now() - interval '1 hour' where id = $1`, [op.id]);
    await processPaymentOps(deps);
    [op] = await q(`select * from public.payment_ops where booking_id = $1 and op = 'capture'`, [b.id]);
    expect(op.status).toBe('succeeded');
  });

  it('paying a far-ahead booking early charges it, and it is refunded in full on free cancellation', async () => {
    setClockTo(new Date());
    const b = await createBooking(deps, host, { propertyId: propId, date: inDays(15), time: '10:00', type: 'deep' });
    await authorizePayment(deps, host, b.id);
    expect(provider.calls.at(-1)).toBe(`authorize:${b.price.total}:charge`);
    expect((await booking(b.id)).payment_state).toBe('captured');
    await performAction(deps, host, b.id, { type: 'cancel' });
    expect(provider.calls.at(-1)).toBe(`refund:${b.price.total}`);
    expect((await booking(b.id)).status).toBe('cancelled');
  });

  it('rejects overlapping jobs for the same cleaner and protects addresses', async () => {
    setClockTo(new Date());
    const a = await createBooking(deps, host, { propertyId: propId, date: inDays(6), time: '11:00', type: 'turnover' });
    const c = await createBooking(deps, host, { propertyId: propId, date: inDays(6), time: '12:00', type: 'turnover' });
    await authorizePayment(deps, host, a.id);
    await authorizePayment(deps, host, c.id);
    await performAction(deps, cleaner, a.id, { type: 'accept' });
    await expect(performAction(deps, cleaner, c.id, { type: 'accept' })).rejects.toThrow(/cruza/);
    await expect(addPhoto(deps, cleaner, a.id, 'after', `otra-reserva/x.jpg`)).rejects.toThrow(/Ruta/);
  });

  it('validates input and ownership', async () => {
    const other = await signUp(db, 'other@x.cl', { role: 'client' });
    await expect(createBooking(deps, other, { propertyId: propId, date: inDays(2), time: '11:00', type: 'turnover' })).rejects.toThrow(/Propiedad/);
    await expect(createBooking(deps, cleaner, { propertyId: propId, date: inDays(2), time: '11:00', type: 'turnover' })).rejects.toThrow(/anfitriones/);
    await expect(createBooking(deps, host, { propertyId: propId, date: inDays(2), time: '25:00', type: 'turnover' })).rejects.toThrow();
    await expect(createBooking(deps, host, { propertyId: propId, date: inDays(-1), time: '11:00', type: 'turnover' })).rejects.toThrow(/anticipación/);
  });

  it('bank transfer: pending until an admin confirms, refunds become manual tasks', async () => {
    setClockTo(new Date());
    const b = await createBooking(deps, host, { propertyId: propId, date: inDays(2), time: '11:00', type: 'turnover' });
    await authorizePayment(deps, host, b.id, undefined, 'transfer');
    expect((await booking(b.id)).payment_state).toBe('pending');
    await asUser(db, cleaner);
    expect((await db.query('select id from public.bookings where id = $1', [b.id])).rows).toHaveLength(0);

    const [pay] = await q<{ id: string; provider: string; state: string }>(`select id, provider, state from public.payments where booking_id = $1 and state = 'pending'`, [b.id]);
    expect(pay.provider).toBe('transfer');
    await expect(confirmTransfer(deps, support, pay.id)).rejects.toThrow(/administradores/);
    await confirmTransfer(deps, admin, pay.id);
    expect((await booking(b.id)).payment_state).toBe('captured');
    await expect(confirmTransfer(deps, admin, pay.id)).rejects.toThrow(/pendiente/);

    // full lifecycle, then a 50 % refund settled by Support
    await performAction(deps, cleaner, b.id, { type: 'accept' });
    const startsAt = chileToUtc(inDays(2), '11:00');
    setClockTo(new Date(startsAt.getTime() - 20 * 60e3));
    await addPhoto(deps, cleaner, b.id, 'before', `${b.id}/before.jpg`);
    await performAction(deps, cleaner, b.id, { type: 'check_in' });
    for (const t of await q<{ id: string }>('select id from public.booking_tasks where booking_id = $1', [b.id])) await setTaskDone(deps, cleaner, b.id, t.id, true);
    await addPhoto(deps, cleaner, b.id, 'after', `${b.id}/a.jpg`);
    setClockTo(new Date(startsAt.getTime() + 3 * 3600e3));
    await performAction(deps, cleaner, b.id, { type: 'submit' });
    await performAction(deps, host, b.id, { type: 'open_dispute', reason: 'quality', detail: 'Quedó polvo en todo el living', refundPct: 50 });
    await performAction(deps, support, b.id, { type: 'resolve', refundPct: 50, note: 'Las fotos muestran polvo; reembolso del 50 %.' });

    // this host already had three cleanings with this cleaner: the lower fee is returned on accept, then half of the new total
    const { total } = await booking(b.id);
    const refunds = await q<{ id: string; status: string; amount: number }>(`select id, status, amount from public.payment_ops where booking_id = $1 and op = 'refund' order by created_at`, [b.id]);
    expect(refunds).toMatchObject([
      { status: 'manual', amount: b.price.total - total },
      { status: 'manual', amount: Math.round(total * 0.5) },
    ]);
    expect(await markRefundsDone(deps, admin, refunds.map((r) => r.id), 'TRF-99')).toBe(2);
    const notes = await q<{ text: string }>('select text from public.notifications where user_id = $1 and booking_id = $2 order by id desc limit 1', [host, b.id]);
    expect(notes[0].text).toMatch(/Te devolvimos/);
  });

  it('a transfer that never arrives releases the booking; the host can switch to card', async () => {
    setClockTo(new Date());
    const a = await createBooking(deps, host, { propertyId: propId, date: inDays(9), time: '11:00', type: 'turnover' });
    await authorizePayment(deps, host, a.id, undefined, 'transfer');
    await authorizePayment(deps, host, a.id); // changes mind: card
    expect((await booking(a.id)).payment_state).toBe('captured');

    const c = await createBooking(deps, host, { propertyId: propId, date: inDays(2), time: '19:00', type: 'turnover' });
    await authorizePayment(deps, host, c.id, undefined, 'transfer');
    setClockTo(new Date(Date.now() + 25 * 3600e3));
    await q(`update public.payments set created_at = now() - interval '25 hours' where booking_id = $1`, [c.id]);
    await systemTick(deps);
    expect((await booking(c.id)).status).toBe('cancelled');
  });

  it('late cleaner cancellations lower reliability without fines; support can excuse them', async () => {
    setClockTo(new Date());
    const b = await createBooking(deps, host, { propertyId: propId, date: inDays(3), time: '16:00', type: 'turnover' });
    await authorizePayment(deps, host, b.id);
    await performAction(deps, cleaner2, b.id, { type: 'accept' });
    const before = (await q(`select reliability_pct, jobs_completed from public.cleaner_profiles where user_id = $1`, [cleaner2]))[0];
    setClockTo(new Date(chileToUtc(inDays(3), '16:00').getTime() - 10 * 3600e3)); // 10 h before
    await performAction(deps, cleaner2, b.id, { type: 'cancel' });
    const row = await booking(b.id);
    expect(row).toMatchObject({ status: 'open', cleaner_id: null });
    expect(row.bonus).toBeGreaterThan(0); // paid by Naki to attract a replacement
    expect(await q('select 1 from public.ledger_entries where booking_id = $1', [b.id])).toHaveLength(0); // no charge to the cleaner
    const [inc] = await q<{ id: number; kind: string }>('select id, kind from public.cleaner_incidents where booking_id = $1', [b.id]);
    expect(inc.kind).toBe('late_cancel');
    const after = (await q(`select reliability_pct from public.cleaner_profiles where user_id = $1`, [cleaner2]))[0];
    expect(after.reliability_pct).toBe(Math.round((100 * before.jobs_completed) / (before.jobs_completed + 1)));

    await expect(excuseIncident(deps, cleaner2, inc.id, 'certificado')).rejects.toThrow(/Soporte/);
    await excuseIncident(deps, support, inc.id, 'Certificado médico');
    expect((await q(`select reliability_pct from public.cleaner_profiles where user_id = $1`, [cleaner2]))[0].reliability_pct).toBe(100);
  });

  it('drops extras that do not apply to the property type', async () => {
    await asUser(db, host);
    const off = (await db.query<{ id: string }>(`insert into public.properties (owner_id, name, comuna, sqm, beds, baths, usage) values ($1, 'Oficina', 'Providencia', 150, 2, 2, 'office') returning id`, [host])).rows[0].id;
    await db.query(`insert into public.property_access (property_id, address) values ($1, 'Av. Siempre Viva 742')`, [off]);
    setClockTo(new Date());
    const b = await createBooking(deps, host, { propertyId: off, date: inDays(5), time: '19:00', type: 'turnover', extras: ['sheets', 'dishes'] });
    const row = await booking(b.id);
    expect(row.extras).toEqual(['dishes']);
    expect(b.price.extras).toBe(2500);
    const zones = (await q<{ zone: string }>('select distinct zone from public.booking_tasks where booking_id = $1', [b.id])).map((r) => r.zone);
    expect(zones).toContain('Puestos de trabajo');
  });
});

describe('no-show', () => {
  it('reopens the job, tells other cleaners and staff, and names the booking by its code', async () => {
    setClockTo(new Date());
    const b = await createBooking(deps, host, { propertyId: propId, date: inDays(3), time: '15:00', type: 'turnover' });
    await authorizePayment(deps, host, b.id);
    await performAction(deps, cleaner, b.id, { type: 'accept' });
    setClockTo(new Date(chileToUtc(inDays(3), '15:00').getTime() + 31 * 60e3));
    await performAction(deps, host, b.id, { type: 'report_no_show' });
    expect(await booking(b.id)).toMatchObject({ status: 'open', cleaner_id: null, payment_state: 'authorized' });
    const notes = await q<{ user_id: string; text: string }>('select user_id, text from public.notifications where booking_id = $1', [b.id]);
    expect(notes.some((n) => n.user_id === cleaner2 && n.text.startsWith('Turno urgente'))).toBe(true);
    expect(notes.some((n) => n.user_id === support && n.text.includes(b.code))).toBe(true);
    expect(notes.every((n) => !n.text.includes(b.id))).toBe(true);
    expect(await q('select kind from public.cleaner_incidents where booking_id = $1', [b.id])).toEqual([{ kind: 'no_show' }]);
    // no coming back for the bonus
    await expect(performAction(deps, cleaner, b.id, { type: 'accept' })).rejects.toThrow(/Ya dejaste/);
    await performAction(deps, cleaner2, b.id, { type: 'accept' });
    await q('update public.cleaner_incidents set excused = true where booking_id = $1', [b.id]);
  });
});
