import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { asSuper, createDb, pgliteSql, signUp, type Db } from './harness';
import { CONDUCT_VERSION } from '../../src/core/conduct';
import { hasEnglish } from '../../src/lib/i18n/dict';
import { MockProvider } from '../../src/lib/payments/mock';
import { TransferProvider } from '../../src/lib/payments/transfer';
import { addPhoto, authorizePayment, createBooking, performAction, setTaskDone, systemTick, type Deps } from '../../src/lib/services/bookings';
import { chileToUtc } from '../../src/lib/services/time';

const H = 3600e3;
let db: Db, deps: Deps, provider: MockProvider, host: string, cleaner: string, admin: string, prop: string;
let clock = Date.now();

const day = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date(Date.now() + n * 864e5));
const q = async <T = any>(sql: string, p: unknown[] = []) => {
  await asSuper(db);
  return (await db.query<T>(sql, p)).rows;
};
const booking = async (id: string) => (await q('select * from public.bookings where id = $1', [id]))[0];
const notes = (user: string, id: string) => q<{ text: string }>('select text from public.notifications where user_id = $1 and booking_id = $2 order by created_at', [user, id]);
const events = (id: string) => q<{ text: string }>('select text from public.booking_events where booking_id = $1 order by id', [id]);
const pspCalls = (kind: string) => provider.calls.filter((c) => c.startsWith(kind));

/** A cleaning `days` ahead at 12:00; `before(h)` moves the clock to h hours before it. */
async function schedule(days: number, cleanerId?: string) {
  const b = await createBooking(deps, host, { propertyId: prop, date: day(days), time: '12:00', type: 'turnover', ...(cleanerId ? { mode: 'direct', cleanerId } : {}) } as Parameters<typeof createBooking>[2]);
  const starts = chileToUtc(day(days), '12:00').getTime();
  return { ...b, before: (h: number) => { clock = starts - h * H; } };
}
/** cron runs every few minutes: run it twice so that repeats would show */
const tick = async () => { await systemTick(deps); return systemTick(deps); };

beforeAll(async () => {
  db = await createDb();
  host = await signUp(db, 'host@x.cl', { role: 'client', full_name: 'Sofía' });
  cleaner = await signUp(db, 'k@x.cl', { role: 'cleaner', full_name: 'Marta' });
  admin = await signUp(db, 'admin@x.cl', { role: 'client', full_name: 'Ana' });
  await q(`update public.profiles set role = 'admin' where id = $1`, [admin]);
  await q(`update public.cleaner_profiles set verification_status = 'verified', conduct_version = '${CONDUCT_VERSION}', comunas = '{Providencia}' where user_id = $1`, [cleaner]);
  [{ id: prop }] = await q<{ id: string }>(`insert into public.properties (owner_id, name, comuna, sqm, beds, baths) values ($1, 'Depto', 'Providencia', 55, 1, 1) returning id`, [host]);
  await q(`insert into public.property_access (property_id, address) values ($1, 'Av. Providencia 1234')`, [prop]);
  await db.query(`update public.platform_settings set settings = '{"transferPayments": true}'`); // off by default
});

beforeEach(async () => {
  clock = Date.now();
  provider = new MockProvider();
  deps = { sql: pgliteSql(db), payments: provider, providers: { mock: provider, transfer: new TransferProvider() }, now: () => new Date(clock) };
  await q(`update public.bookings set status = 'cancelled'`);
  await q(`update public.payments set state = 'failed'`);
});

describe('a cleaning scheduled weeks ahead', () => {
  it('stays scheduled without payment, is asked for once and reminded once, then released at no charge', async () => {
    const b = await schedule(30);
    expect(b.payLater).toBe(true);
    clock += 5 * H;
    await tick();
    b.before(80);
    await tick();
    expect((await booking(b.id)).status).toBe('open');
    expect(await notes(host, b.id)).toEqual([]);

    b.before(71);
    await tick();
    expect((await notes(host, b.id)).map((n) => n.text)).toEqual([expect.stringMatching(/^Ya puedes pagar/)]);
    b.before(47);
    await tick();
    expect((await notes(host, b.id)).map((n) => n.text)).toEqual([expect.stringMatching(/^Ya puedes/), expect.stringMatching(/^Último aviso/)]);
    expect((await booking(b.id)).status).toBe('open');

    b.before(24);
    await tick();
    expect((await booking(b.id)).status).toBe('cancelled');
    const all = [...(await notes(host, b.id)), ...(await events(b.id))].map((n) => n.text);
    expect(all).toHaveLength(7);
    for (const text of all) expect(hasEnglish(text), text).toBe(true);
    expect(await notes(cleaner, b.id)).toEqual([]); // never offered while unpaid
    expect(provider.calls).toEqual([]);
  });

  it('paid in the window is held, not charged, and cleaners see it', async () => {
    const b = await schedule(20);
    b.before(70);
    await tick();
    await authorizePayment(deps, host, b.id);
    expect(provider.calls).toEqual([`authorize:${b.price.total}:hold`]);
    expect(await notes(cleaner, b.id)).toHaveLength(1);
    b.before(23);
    await tick();
    expect((await booking(b.id)).status).toBe('open');
  });

  it('can be cancelled before paying, without telling the cleaner who never saw it', async () => {
    const b = await schedule(20, cleaner);
    await performAction(deps, host, b.id, { type: 'cancel' });
    expect((await booking(b.id)).status).toBe('cancelled');
    expect(await notes(cleaner, b.id)).toEqual([]);
    expect(provider.calls).toEqual([]);
  });

  it('survives an early transfer that never arrived', async () => {
    const b = await schedule(20);
    await authorizePayment(deps, host, b.id, undefined, 'transfer');
    clock += 25 * H;
    await tick();
    expect((await booking(b.id)).status).toBe('open');
    const [n] = await notes(host, b.id).then((r) => r.filter((x) => x.text.startsWith('No recibimos')));
    expect(hasEnglish(n.text)).toBe(true);
    b.before(70);
    await tick();
    await authorizePayment(deps, host, b.id);
    expect((await booking(b.id)).payment_state).toBe('authorized');
  });

  it('is not released while its transfer is waiting for confirmation', async () => {
    const b = await schedule(20);
    b.before(30);
    await authorizePayment(deps, host, b.id, undefined, 'transfer');
    await q('update public.payments set created_at = $2 where booking_id = $1', [b.id, new Date(clock).toISOString()]);
    b.before(20);
    await tick();
    expect((await booking(b.id)).status).toBe('open');
  });
});

it('bank transfer is refused unless it is turned on', async () => {
  const b = await schedule(2);
  await q(`update public.platform_settings set settings = '{}'`);
  await expect(authorizePayment(deps, host, b.id, undefined, 'transfer')).rejects.toThrow('Método de pago no disponible');
  await authorizePayment(deps, host, b.id);
  await q(`update public.platform_settings set settings = '{"transferPayments": true}'`);
  expect((await booking(b.id)).payment_state).toBe('authorized');
});

it('a close booking still expires after 2 hours unpaid', async () => {
  const b = await schedule(2);
  expect(b.payLater).toBe(false);
  clock += 2.1 * H;
  await tick();
  expect((await booking(b.id)).status).toBe('cancelled');
});

describe('a hold about to expire', () => {
  async function disputed() {
    const b = await schedule(2);
    await authorizePayment(deps, host, b.id);
    await performAction(deps, cleaner, b.id, { type: 'accept' });
    b.before(0.3);
    await addPhoto(deps, cleaner, b.id, 'before', `${b.id}/b.jpg`);
    await performAction(deps, cleaner, b.id, { type: 'check_in' });
    for (const t of await q<{ id: string }>('select id from public.booking_tasks where booking_id = $1', [b.id])) await setTaskDone(deps, cleaner, b.id, t.id, true);
    await addPhoto(deps, cleaner, b.id, 'after', `${b.id}/a.jpg`);
    await performAction(deps, cleaner, b.id, { type: 'submit' });
    await performAction(deps, host, b.id, { type: 'open_dispute', reason: 'quality', detail: 'Quedó polvo en todo el living', refundPct: 60 });
    return b;
  }

  it('is charged at day 6, once, and the claim is then settled with a refund', async () => {
    const b = await disputed();
    clock = Date.now() + 5.9 * 24 * H;
    await tick();
    expect(pspCalls('capture')).toEqual([]);
    clock = Date.now() + 6.1 * 24 * H;
    await tick();
    expect(pspCalls('capture')).toEqual([`capture:${b.price.total}`]);
    expect(await booking(b.id)).toMatchObject({ status: 'disputed', payment_state: 'captured' });
    for (const e of await events(b.id)) expect(hasEnglish(e.text), e.text).toBe(true);

    await performAction(deps, admin, b.id, { type: 'resolve', refundPct: 30, note: 'Las fotos muestran polvo en el living.' });
    await tick();
    const refund = Math.round(b.price.total * 0.3);
    expect(pspCalls('refund')).toEqual([`refund:${refund}`]);
    expect(pspCalls('capture')).toHaveLength(1);
    expect(await booking(b.id)).toMatchObject({ status: 'completed' });
    expect((await q(`select op, amount from public.payment_ops where booking_id = $1 and op = 'payout'`, [b.id]))).toHaveLength(1);
  });

  it('alerts staff once if the charge fails, and retries', async () => {
    const b = await disputed();
    clock = Date.now() + 6.1 * 24 * H;
    provider.failNext = 2;
    await tick();
    const alerts = (await notes(admin, b.id)).filter((n) => n.text.startsWith('URGENTE: no pudimos cobrar'));
    expect(alerts).toHaveLength(1);
    expect(hasEnglish(alerts[0].text)).toBe(true);
    expect((await booking(b.id)).payment_state).toBe('authorized');
    await systemTick(deps);
    expect((await booking(b.id)).payment_state).toBe('captured');
  });
});
