import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { asService, asSuper, asUser, createDb, pgliteSql, signUp, type Db } from './harness';
import { CONDUCT_VERSION } from '../../src/core/conduct';
import { hasEnglish } from '../../src/lib/i18n/dict';
import { MockProvider } from '../../src/lib/payments/mock';
import { authorizePayment, createBooking, performAction } from '../../src/lib/services/bookings';
import { DEMO_CALENDAR_URL, approveTurnover, connectCalendar, disconnectCalendar, hostCalendar, skipTurnover, syncDueCalendars, type CalendarDeps } from '../../src/lib/services/calendars';
import { chileToUtc } from '../../src/lib/services/time';

const LINK = 'https://www.airbnb.com/calendar/ical/123.ics?s=secret';
let db: Db, deps: CalendarDeps, host: string, other: string, cleaner: string, prop: string;
let clock = Date.now();
let respond: (url: string) => Response;
let fetched: string[] = [];

const chileDate = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(d);
const inDays = (n: number) => chileDate(new Date(Date.now() + n * 864e5));
type Stay = [uid: string, from: number, to: number, summary?: string];
const ics = (...stays: Stay[]) =>
  `BEGIN:VCALENDAR\r\n${stays.map(([uid, a, b, s = 'Reserved']) => `BEGIN:VEVENT\r\nDTEND;VALUE=DATE:${inDays(b).replaceAll('-', '')}\r\nDTSTART;VALUE=DATE:${inDays(a).replaceAll('-', '')}\r\nUID:${uid}\r\nSUMMARY:${s}\r\nEND:VEVENT\r\n`).join('')}END:VCALENDAR\r\n`;
const feed = (...stays: Stay[]) => (respond = () => new Response(ics(...stays)));
const q = async <T = any>(sql: string, p: unknown[] = []) => {
  await asSuper(db);
  return (await db.query<T>(sql, p)).rows;
};
const connect = (over: Partial<Parameters<typeof connectCalendar>[2]> = {}, who = host) => connectCalendar(deps, who, { propertyId: prop, url: LINK, checkoutTime: '11:00', checkinTime: '15:00', ...over });
const later = async (minutes = 31) => {
  clock += minutes * 60e3;
  return syncDueCalendars(deps);
};
const list = async () => (await hostCalendar(deps, host))!.turnovers;
const notes = () => q<{ text: string; booking_id: string | null }>('select text, booking_id from public.notifications where user_id = $1 order by created_at', [host]);

async function property(owner: string, usage = 'short_rental') {
  const [p] = await q<{ id: string }>(`insert into public.properties (owner_id, name, comuna, sqm, beds, baths, usage) values ($1, 'Depto', 'Providencia', 55, 1, 1, $2) returning id`, [owner, usage]);
  await q(`insert into public.property_access (property_id, address) values ($1, 'Av. Providencia 1234')`, [p.id]);
  return p.id;
}

beforeAll(async () => {
  db = await createDb();
  const provider = new MockProvider();
  deps = {
    sql: pgliteSql(db), payments: provider, providers: { mock: provider }, now: () => new Date(clock),
    fetchImpl: (async (url: string) => { fetched.push(url); return respond(url); }) as unknown as typeof fetch,
  };
  host = await signUp(db, 'host@x.cl', { role: 'client', full_name: 'Sofía' });
  other = await signUp(db, 'other@x.cl', { role: 'client', full_name: 'Pedro' });
  cleaner = await signUp(db, 'k@x.cl', { role: 'cleaner', full_name: 'Marta' });
  await q(`update public.cleaner_profiles set verification_status = 'verified', conduct_version = '${CONDUCT_VERSION}', comunas = '{Providencia}' where user_id = $1`, [cleaner]);
});

beforeEach(async () => {
  clock = Date.now();
  fetched = [];
  await q('delete from public.property_calendars');
  await q('delete from public.notifications');
  await q(`update public.profiles set client_level = 'basic' where id = $1`, [host]);
  prop = await property(host);
});

describe('connecting', () => {
  it('suggests a cleaning per checkout, with price, and does not notify the first time', async () => {
    feed(['a', 1, 5], ['b', 5, 8], ['block', 9, 12, 'Airbnb (Not available)'], ['past', -5, -2], ['far', 130, 140]);
    await connect();
    const t = await list();
    expect(t.map((x) => [x.date, x.same_day, x.deadline, x.status])).toEqual([[inDays(5), true, '15:00', 'suggested'], [inDays(8), false, null, 'suggested']]);
    expect(t[0].total).toBeGreaterThan(0);
    expect(await notes()).toEqual([]);
  });

  it('rejects wrong links without fetching them, other hosts, other uses and impossible times', async () => {
    feed(['a', 1, 5]);
    await expect(connect({ url: 'https://evil.io/calendar/ical/1.ics' })).rejects.toThrow('Pega el enlace');
    await expect(connect({ url: '' })).rejects.toThrow('Pega el enlace');
    await expect(connect({}, other)).rejects.toThrow('Propiedad no encontrada');
    await expect(connect({ checkoutTime: '16:00' })).rejects.toThrow('hora de llegada');
    await expect(connect({ propertyId: await property(host, 'home') })).rejects.toThrow('arriendo corto');
    expect(fetched).toEqual([]);
    expect(await q('select 1 from public.property_calendars')).toEqual([]);
  });

  it('follows redirects only to Airbnb calendars, and saves nothing if the download is not a calendar', async () => {
    respond = () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/meta-data' } });
    await expect(connect()).rejects.toThrow('No pudimos leer');
    expect(fetched).toHaveLength(1);
    respond = (u) => (u.includes('.com/') ? new Response(null, { status: 301, headers: { location: 'https://www.airbnb.cl/calendar/ical/123.ics?s=secret' } }) : new Response(ics(['a', 1, 5])));
    await connect();
    respond = () => new Response(null, { status: 302, headers: { location: LINK } });
    fetched = [];
    await expect(connect()).rejects.toThrow('No pudimos leer');
    expect(fetched).toHaveLength(4);
    respond = () => new Response('<html></html>');
    await expect(connect()).rejects.toThrow('No pudimos leer');
    respond = () => new Response('x'.repeat(2_000_001));
    await expect(connect()).rejects.toThrow('No pudimos leer');
    respond = () => new Response('', { status: 404 });
    await expect(connect()).rejects.toThrow('ya no reconoce');
  });

  it('keeps the link when only the times change, and the sample calendar works only in demo mode', async () => {
    feed(['a', 1, 5], ['b', 5, 9]);
    await connect();
    await connect({ url: '', checkinTime: '16:00' });
    expect((await q('select url from public.property_calendars'))[0].url).toBe(LINK);
    expect((await list())[0].deadline).toBe('16:00');

    fetched = [];
    respond = () => new Response('', { status: 404 });
    await expect(connect({ url: DEMO_CALENDAR_URL })).rejects.toThrow();
    fetched = [];
    const demo = { ...deps, demoCalendar: true };
    await connectCalendar(demo, host, { propertyId: prop, url: DEMO_CALENDAR_URL, checkoutTime: '11:00', checkinTime: '15:00' });
    const days = async () => (await list()).map((x) => x.date);
    const before = await days();
    expect(before.length).toBeGreaterThanOrEqual(4);
    clock += 864e5;
    await syncDueCalendars(demo);
    // a day later the same stays are still there
    expect((await days()).slice(0, 3)).toEqual(before.filter((d) => d >= chileDate(new Date(clock))).slice(0, 3));
    expect(fetched).toEqual([]);
  });
});

describe('scheduled reads', () => {
  it('reads each calendar at most every 30 minutes and notifies once per batch', async () => {
    feed(['a', 1, 5]);
    await connect();
    fetched = [];
    expect((await later(10)).calendars).toBe(0);
    feed(['a', 1, 5], ['b', 6, 9], ['c', 10, 12]);
    expect(await later()).toEqual({ calendars: 1, failed: 0 });
    expect((await notes()).map((n) => n.text)).toEqual(['Tu calendario de Airbnb tiene limpiezas por confirmar en Depto: 2.']);
    await later();
    expect(await notes()).toHaveLength(1);
    await q('update public.properties set archived = true where id = $1', [prop]);
    expect((await later()).calendars).toBe(0);
  });

  it('a failed read changes nothing, is shown, and clears itself', async () => {
    feed(['a', 1, 5]);
    await connect();
    for (const bad of [() => new Response('', { status: 500 }), () => new Response(ics(['a', 1, 5]).slice(0, 60)), () => { throw new Error('network'); }]) {
      respond = bad;
      expect((await later()).failed).toBe(1);
      expect(await list()).toHaveLength(1);
      expect((await hostCalendar(deps, host))!.properties.find((p) => p.id === prop)!.last_error).toContain('No pudimos leer');
    }
    feed(['a', 1, 5]);
    await later();
    expect((await hostCalendar(deps, host))!.properties.find((p) => p.id === prop)!.last_error).toBeNull();
  });

  it('suggestions follow the reservation; a skipped one returns only if the date moves', async () => {
    feed(['a', 1, 5], ['b', 6, 9]);
    await connect();
    await skipTurnover(deps, host, (await list())[0].id);
    await later();
    expect((await list()).map((x) => x.status)).toEqual(['skipped', 'suggested']);
    feed(['a', 1, 4]);
    await later();
    expect((await list()).map((x) => [x.date, x.status])).toEqual([[inDays(4), 'suggested']]);
    feed(['a', 1, 4], ['b', 6, 9]);
    await later();
    expect(await list()).toHaveLength(2);
  });
});

describe('approving', () => {
  it('creates one normal booking, ready to pay', async () => {
    feed(['a', 1, 5], ['b', 5, 9]);
    await connect();
    const [t] = await list();
    const results = await Promise.allSettled([approveTurnover(deps, host, t.id), approveTurnover(deps, host, t.id)]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    const rows = await q('select * from public.bookings where property_id = $1', [prop]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ source: 'ical', mode: 'market', status: 'open', payment_state: 'pending', total: t.total });
    expect(new Date(rows[0].starts_at)).toEqual(chileToUtc(inDays(5), '11:00'));
    expect(new Date(rows[0].deadline_at)).toEqual(chileToUtc(inDays(5), '15:00'));
    expect((await list())[0]).toMatchObject({ status: 'booked', booking: { code: rows[0].code, unpaid: true, otherDate: false } });
    await authorizePayment(deps, host, rows[0].id);
    await performAction(deps, cleaner, rows[0].id, { type: 'accept' });
    expect((await list())[0].booking?.unpaid).toBe(false);
  });

  it('is only for the owner, and a failure leaves the suggestion open', async () => {
    feed(['a', 1, 5], ['b', 5, 9]);
    await connect();
    const [t] = await list();
    await expect(approveTurnover(deps, other, t.id)).rejects.toThrow('ya cambió');
    await expect(skipTurnover(deps, other, t.id)).rejects.toThrow('ya cambió');
    await expect(approveTurnover(deps, host, t.id, '16:00')).rejects.toThrow('hora límite');
    expect((await list())[0].status).toBe('suggested');
    await approveTurnover(deps, host, t.id, '12:30');
    expect((await list())[0].status).toBe('booked');
  });

  it('comes back if the booking is cancelled', async () => {
    feed(['a', 1, 5]);
    await connect();
    const [t] = await list();
    const b = await approveTurnover(deps, host, t.id);
    await expect(skipTurnover(deps, host, t.id)).rejects.toThrow('ya cambió');
    await q(`update public.bookings set status = 'cancelled' where id = $1`, [b.id]);
    expect((await list())[0]).toMatchObject({ status: 'suggested', booking: null });
    await approveTurnover(deps, host, t.id);
    expect((await list())[0].status).toBe('booked');
  });

  it('asks the usual cleaner first for frequent clients', async () => {
    const past = await createBooking({ ...deps, now: () => new Date(Date.now() - 10 * 864e5) }, host, { propertyId: prop, date: inDays(-5), time: '11:00', type: 'turnover' });
    await q(`update public.bookings set status = 'completed', cleaner_id = $2 where id = $1`, [past.id, cleaner]);
    await q(`update public.profiles set client_level = 'plus' where id = $1`, [host]);
    feed(['a', 1, 5]);
    await connect();
    const b = await approveTurnover(deps, host, (await list())[0].id);
    expect((await q('select mode, status, cleaner_id from public.bookings where id = $1', [b.id]))[0]).toEqual({ mode: 'direct', status: 'requested', cleaner_id: cleaner });
  });

  it('never changes a booked cleaning: tells the host once', async () => {
    feed(['a', 1, 5], ['b', 6, 9], ['c', 10, 14]);
    await connect();
    const ids = (await list()).map((x) => x.id);
    const made = [];
    for (const id of ids) made.push(await approveTurnover(deps, host, id));
    const before = await q('select * from public.bookings where property_id = $1 order by starts_at', [prop]);
    // a leaves a day later (now the day b arrives), b is cancelled, a guest arrives when c leaves
    feed(['a', 1, 6], ['c', 10, 14], ['d', 14, 20]);
    await later();
    await later();
    const texts = (await notes()).map((n) => n.text);
    expect(texts).toHaveLength(4);
    expect(texts.join('\n')).toMatch(new RegExp(`cambió su salida .*${made[0].code}`));
    expect(texts.join('\n')).toMatch(new RegExp(`ya no está en tu calendario.*${made[1].code}`));
    expect(texts.join('\n')).toMatch(new RegExp(`mismo día de la limpieza ${made[2].code}`));
    for (const text of texts) expect(hasEnglish(text), text).toBe(true);
    expect(await q('select * from public.bookings where property_id = $1 order by starts_at', [prop])).toEqual(before);
    expect((await list())[0]).toMatchObject({ status: 'booked', booking: { otherDate: true } });
  });

  it('points out a cleaning the host already booked by hand that day', async () => {
    const b = await createBooking(deps, host, { propertyId: prop, date: inDays(5), time: '20:00', type: 'turnover' });
    feed();
    await connect();
    feed(['a', 1, 5]);
    await later();
    expect((await list())[0].already).toBe(b.code);
    expect(await notes()).toEqual([]);
  });

  it('disconnecting forgets the link and keeps the bookings', async () => {
    feed(['a', 1, 5]);
    await connect();
    const b = await approveTurnover(deps, host, (await list())[0].id);
    await expect(disconnectCalendar(deps, other, prop)).rejects.toThrow('Propiedad no encontrada');
    await disconnectCalendar(deps, host, prop);
    expect(await list()).toEqual([]);
    expect(await q('select 1 from public.bookings where id = $1', [b.id])).toHaveLength(1);
  });
});

describe('privacy and rollout', () => {
  it('nobody can read the link or suggestions directly, not even the owner', async () => {
    feed(['a', 1, 5]);
    await connect();
    for (const who of [host, other, cleaner])
      for (const table of ['property_calendars', 'calendar_turnovers']) {
        await asUser(db, who);
        await expect(db.query(`select * from public.${table}`)).rejects.toThrow('permission denied');
        await expect(db.query(`delete from public.${table}`)).rejects.toThrow('permission denied');
      }
    expect(JSON.stringify(await hostCalendar(deps, host))).not.toContain('secret');
    expect((await hostCalendar(deps, other))!.turnovers).toEqual([]);
    await asService(db);
    expect((await db.query('select 1 from public.property_calendars')).rows).toHaveLength(1);
  });

  it('without the tables the page is simply not available', async () => {
    await q('drop table public.calendar_turnovers, public.property_calendars');
    expect(await hostCalendar(deps, host)).toBeNull();
    await expect(syncDueCalendars(deps)).rejects.toMatchObject({ code: '42P01' });
  });
});
