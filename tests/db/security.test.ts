import { beforeAll, describe, expect, it } from 'vitest';
import { asService, asSuper, asUser, createDb, signUp, type Db } from './harness';
import { quote, transition, type BookingState } from '../../src/core';

let db: Db;
let host: string, host2: string, cleaner: string, newbie: string, support: string;
let propId: string, bookingId: string;

const price = quote({
  property: { sqm: 55, beds: 1, baths: 1 }, type: 'turnover', extras: [], equipmentBy: 'client',
  mode: 'market', recurrence: 'none', startsAt: new Date(Date.now() + 30 * 3600e3), now: new Date(),
});

beforeAll(async () => {
  db = await createDb();
  host = await signUp(db, 'host@x.cl', { role: 'client', full_name: 'Sofía' });
  host2 = await signUp(db, 'host2@x.cl', { role: 'client' });
  cleaner = await signUp(db, 'k@x.cl', { role: 'cleaner', full_name: 'Marta' });
  newbie = await signUp(db, 'n@x.cl', { role: 'cleaner' });
  support = await signUp(db, 's@x.cl', { role: 'support' }); // must NOT become staff via metadata

  await asSuper(db);
  await db.query(`update public.cleaner_profiles set verification_status = 'verified' where user_id = $1`, [cleaner]);

  await asUser(db, host);
  const p = await db.query<{ id: string }>(
    `insert into public.properties (owner_id, name, comuna, sqm, beds, baths) values ($1, 'Depto Providencia', 'Providencia', 55, 1, 1) returning id`,
    [host],
  );
  propId = p.rows[0].id;
  await db.query(`insert into public.property_access (property_id, address, instructions) values ($1, 'Av. Providencia 1234', 'Caja de llaves 4821')`, [propId]);

  await asService(db);
  const b = await db.query<{ id: string }>(
    `insert into public.bookings (property_id, client_id, mode, cleaning_type, equipment_by, comuna, starts_at, status, payment_state, price, total, cleaner_pay)
     values ($1, $2, 'market', 'turnover', 'client', 'Providencia', now() + interval '30 hours', 'open', 'authorized', $3, $4, $5) returning id`,
    [propId, host, JSON.stringify(price), price.total, price.cleanerPay],
  );
  bookingId = b.rows[0].id;
});

const count = async (sql: string, params: unknown[] = []) => (await db.query<{ n: number }>(`select count(*)::int n from (${sql}) x`, params)).rows[0].n;

describe('signup trigger', () => {
  it('creates profiles and refuses self-assigned staff roles', async () => {
    await asSuper(db);
    const roles = await db.query<{ id: string; role: string }>('select id, role from public.profiles');
    const byId = Object.fromEntries(roles.rows.map((r) => [r.id, r.role]));
    expect(byId[host]).toBe('client');
    expect(byId[cleaner]).toBe('cleaner');
    expect(byId[support]).toBe('client');
    expect(await count('select 1 from public.cleaner_profiles')).toBe(2);
  });
});

describe('row level security', () => {
  it('hosts only see their own properties and bookings', async () => {
    await asUser(db, host2);
    expect(await count('select * from public.properties')).toBe(0);
    expect(await count('select * from public.bookings')).toBe(0);
    expect(await count('select * from public.property_access')).toBe(0);
    await asUser(db, host);
    expect(await count('select * from public.properties')).toBe(1);
    expect(await count('select * from public.bookings')).toBe(1);
  });

  it('only verified cleaners see open jobs, and never the address before being assigned', async () => {
    await asUser(db, newbie);
    expect(await count('select * from public.bookings')).toBe(0);
    await asUser(db, cleaner);
    expect(await count('select * from public.bookings')).toBe(1);
    expect(await count('select * from public.properties')).toBe(1);
    expect(await count('select * from public.property_access')).toBe(0);
  });

  it('users cannot change booking state, roles or verification directly', async () => {
    await asUser(db, host);
    await db.query(`update public.bookings set status = 'completed' where id = $1`, [bookingId]).catch(() => null);
    await asUser(db, cleaner);
    await expect(db.query(`update public.cleaner_profiles set verification_status = 'verified' where user_id = $1`, [cleaner])).rejects.toThrow();
    await expect(db.query(`update public.profiles set role = 'admin' where id = $1`, [cleaner])).rejects.toThrow();
    await expect(db.query(`insert into public.ledger_entries (booking_id, type, amount, party, description) values ($1, 'cleaner_payout', 999999, 'cleaner', 'x')`, [bookingId])).rejects.toThrow();
    await expect(
      db.query(`select public.apply_booking_transition($1, 1, $2, '{"status":"completed"}'::jsonb)`, [bookingId, cleaner]),
    ).rejects.toThrow();
    await asSuper(db);
    const st = await db.query<{ status: string }>('select status from public.bookings where id = $1', [bookingId]);
    expect(st.rows[0].status).toBe('open');
  });

  it('cleaners can edit their bio but not their rating', async () => {
    await asUser(db, cleaner);
    await db.query(`update public.cleaner_profiles set bio = 'Hola' where user_id = $1`, [cleaner]);
    await expect(db.query(`update public.cleaner_profiles set rating_avg = 5 where user_id = $1`, [cleaner])).rejects.toThrow();
  });
});

describe('apply_booking_transition', () => {
  const load = async (): Promise<BookingState & { version: number }> => {
    await asService(db);
    const r = await db.query<Record<string, any>>('select * from public.bookings where id = $1', [bookingId]);
    const x = r.rows[0];
    return {
      id: x.id, clientId: x.client_id, cleanerId: x.cleaner_id, mode: x.mode, status: x.status, payment: x.payment_state,
      startsAt: new Date(x.starts_at).toISOString(), price: x.price, bonus: x.bonus, tip: x.tip,
      submittedAt: x.submitted_at, reviewDeadline: x.review_deadline, dispute: x.dispute, version: x.version,
    };
  };

  it('persists a domain transition atomically and reveals the address to the assigned cleaner', async () => {
    const b = await load();
    const { next, effects } = transition(b, { type: 'accept' }, { id: cleaner, role: 'cleaner', verified: true }, new Date());
    await db.query(
      `select public.apply_booking_transition($1, $2, $3, $4, $5, $6, $7, $8)`,
      [bookingId, b.version, cleaner, JSON.stringify({ status: next.status, cleaner_id: next.cleanerId }), '[]', '[]',
        JSON.stringify(effects.events), JSON.stringify([{ user_id: host, text: 'Confirmada' }])],
    );
    const after = await load();
    expect(after).toMatchObject({ status: 'accepted', cleanerId: cleaner, version: b.version + 1 });

    await asUser(db, cleaner);
    const acc = await db.query<{ instructions: string }>('select instructions from public.property_access');
    expect(acc.rows[0].instructions).toBe('Caja de llaves 4821');
    await asUser(db, host);
    expect(await count('select * from public.notifications')).toBe(1);
    expect(await count('select * from public.booking_events')).toBe(1);
  });

  it('rejects stale writes (optimistic concurrency)', async () => {
    await asService(db);
    await expect(
      db.query(`select public.apply_booking_transition($1, 1, null, '{"status":"cancelled"}'::jsonb)`, [bookingId]),
    ).rejects.toThrow(/version_conflict/);
  });

  it('writes ledger rows and PSP instructions for a settlement', async () => {
    let b = await load();
    const k = { id: cleaner, role: 'cleaner' as const, verified: true };
    const startsAt = new Date(b.startsAt).getTime();
    const steps = [
      transition(b, { type: 'check_in' }, k, new Date(startsAt - 30 * 60e3)),
    ];
    b = { ...steps[0].next, version: b.version } as typeof b;
    const sub = transition(b, { type: 'submit', evidence: { tasksDone: 5, tasksTotal: 5, afterPhotos: 1 } }, k, new Date(startsAt + 3 * 3600e3));
    const appr = transition(sub.next, { type: 'approve', rating: 5 }, { id: host, role: 'client' }, new Date(startsAt + 4 * 3600e3));

    await db.query(`select public.apply_booking_transition($1, $2, $3, $4, $5, $6, $7)`, [
      bookingId, b.version, host,
      JSON.stringify({ status: appr.next.status, payment_state: appr.next.payment }),
      JSON.stringify(appr.effects.ledger), JSON.stringify(appr.effects.payments), JSON.stringify(appr.effects.events),
    ]);
    const sums = await db.query<{ type: string; s: number }>(
      'select type, sum(amount)::int s from public.ledger_entries where booking_id = $1 group by type', [bookingId]);
    const m = Object.fromEntries(sums.rows.map((r) => [r.type, r.s]));
    expect(m.client_charge).toBe(price.total);
    expect(m.cleaner_payout + m.platform_revenue).toBe(price.total);
    const ops = await db.query<{ op: string; amount: number; status: string }>('select op, amount, status from public.payment_ops where booking_id = $1', [bookingId]);
    expect(ops.rows).toEqual([{ op: 'capture', amount: price.total, status: 'pending' }]);

    await asSuper(db);
    const jobs = await db.query<{ jobs_completed: number }>('select jobs_completed from public.cleaner_profiles where user_id = $1', [cleaner]);
    expect(jobs.rows[0].jobs_completed).toBe(1);

    // participants can audit their own money trail
    await asUser(db, cleaner);
    expect(await count('select * from public.ledger_entries')).toBe(3);
    await asUser(db, host2);
    expect(await count('select * from public.ledger_entries')).toBe(0);
  });

  it('keeps ratings in sync via trigger', async () => {
    await asService(db);
    await db.query('insert into public.reviews (booking_id, client_id, cleaner_id, rating) values ($1, $2, $3, 4)', [bookingId, host, cleaner]);
    await asUser(db, host2);
    const r = await db.query<{ rating_avg: string; rating_count: number }>('select rating_avg, rating_count from public.cleaner_profiles where user_id = $1', [cleaner]);
    expect(Number(r.rows[0].rating_avg)).toBe(4);
    expect(r.rows[0].rating_count).toBe(1);
  });
});
