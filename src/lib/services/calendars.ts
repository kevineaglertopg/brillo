/**
 * Airbnb calendars: connect a property's calendar link, read it on a schedule and
 * turn each guest checkout into a suggested cleaning the host approves or skips.
 * A suggestion only becomes a booking through createBooking(), like any other.
 */
import { z } from 'zod';
import { DomainError, airbnbCalendarUrl, diffCheckouts, isPayLater, parseCheckouts, quote, type KnownTurnover, type TurnoverStatus } from '@/core';
import { asService, type Sql } from '@/lib/db/sql';
import { createBooking, isKnownCleaner, loadSettings, regularCleaner, type Deps } from './bookings';
import { chileParts, chileToUtc } from './time';

export interface CalendarDeps extends Deps {
  fetchImpl?: typeof fetch;
  /** demo sites only: accept DEMO_CALENDAR_URL, a made-up calendar that is never downloaded */
  demoCalendar?: boolean;
}

/** How often the scheduled task reads each calendar, and how many per run. */
const SYNC_EVERY_MINUTES = 30;
const SYNC_BATCH = 20;
const MAX_BYTES = 2_000_000;
const MAX_REDIRECTS = 3;
/** bookings can be made up to this many days ahead */
const HORIZON_DAYS = 120;

export const DEMO_CALENDAR_URL = 'https://www.airbnb.com/calendar/ical/demo.ics';

const nowOf = (d: Deps) => (d.now ? d.now() : new Date());
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const dayMonth = (date: string) => `${date.slice(8)}-${date.slice(5, 7)}`;

/** The feature's tables may not exist yet: the code can be deployed before the migration. */
export const isMissingTable = (e: unknown) => (e as { code?: string } | null)?.code === '42P01';

// ───────────────────────── download ─────────────────────────

class CalendarError extends DomainError {
  constructor(message: string) {
    super(message, 'invalid_input');
  }
}
const UNREACHABLE = 'No pudimos leer el calendario de Airbnb. Lo intentaremos de nuevo en unos minutos.';

/** A made-up calendar: a stay ends every 4 days, and every other one is followed by a guest the same day. */
function demoIcs(today: string): string {
  const compact = (epochDay: number) => new Date(epochDay * 864e5).toISOString().slice(0, 10).replaceAll('-', '');
  const event = (from: number, to: number, summary: string) =>
    `BEGIN:VEVENT\r\nDTEND;VALUE=DATE:${compact(to)}\r\nDTSTART;VALUE=DATE:${compact(from)}\r\nUID:${compact(to)}@demo\r\nSUMMARY:${summary}\r\nEND:VEVENT\r\n`;
  // counted from a fixed day, so that the stays do not move from one day to the next
  const first = Math.floor(Date.parse(today) / 864e5 / 4) + 1;
  const events = [0, 1, 2, 3].map((i) => {
    const end = (first + i) * 4;
    if ((first + i) % 2) return event(end - 4, end, 'Reserved');
    return event(end - 4, end - 3, 'Airbnb (Not available)') + event(end - 3, end, 'Reserved');
  });
  return `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${events.join('')}END:VCALENDAR\r\n`;
}

async function download(deps: CalendarDeps, link: string): Promise<string> {
  if (deps.demoCalendar && link === DEMO_CALENDAR_URL) return demoIcs(chileParts(nowOf(deps)).date);
  const f = deps.fetchImpl ?? fetch;
  let url = link;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let res: Response;
    try {
      res = await f(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000), headers: { accept: 'text/calendar' }, cache: 'no-store' });
    } catch {
      throw new CalendarError(UNREACHABLE);
    }
    if (res.status >= 300 && res.status < 400) {
      // only follow redirects that are Airbnb calendar links themselves
      const next = res.headers.get('location');
      const safe = next && URL.canParse(next, url) ? airbnbCalendarUrl(new URL(next, url).toString()) : null;
      if (!safe) throw new CalendarError(UNREACHABLE);
      url = safe;
      continue;
    }
    if ([401, 403, 404, 410].includes(res.status)) throw new CalendarError('Airbnb ya no reconoce este enlace. Copia uno nuevo desde tu calendario y pégalo aquí.');
    if (!res.ok || !res.body) throw new CalendarError(UNREACHABLE);
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      for await (const c of res.body as unknown as AsyncIterable<Uint8Array>) {
        size += c.byteLength;
        if (size > MAX_BYTES) break;
        chunks.push(c);
      }
    } catch {
      throw new CalendarError(UNREACHABLE);
    }
    if (size > MAX_BYTES) throw new CalendarError(UNREACHABLE);
    return Buffer.concat(chunks).toString('utf8');
  }
  throw new CalendarError(UNREACHABLE);
}

async function readCheckouts(deps: CalendarDeps, url: string) {
  const text = await download(deps, url);
  try {
    return parseCheckouts(text);
  } catch {
    throw new CalendarError(UNREACHABLE);
  }
}

// ───────────────────────── sync ─────────────────────────

const ACTIVE = `b.status not in ('cancelled', 'refunded', 'completed')`;
const CHILE_DAY = `to_char(b.starts_at at time zone 'America/Santiago', 'YYYY-MM-DD')`;

/** Save what changed. Bookings are never touched: the host is told and decides. */
async function applyCheckouts(tx: Sql, propertyId: string, url: string, current: ReturnType<typeof parseCheckouts>, now: Date, firstTime: boolean) {
  const [cal] = await tx.query<{ owner_id: string; name: string }>(
    `select p.owner_id, p.name from public.property_calendars c join public.properties p on p.id = c.property_id
      where c.property_id = $1 and c.url = $2 for update of c`,
    [propertyId, url],
  );
  if (!cal) return 0; // disconnected or replaced while downloading
  const at = now.toISOString();
  const today = chileParts(now).date;
  const rows = await tx.query<KnownTurnover & { booking_id: string | null; code: string | null }>(
    `select t.event_uid uid, t.checkout_date date, t.same_day "sameDay", t.status, b.id booking_id, b.code
       from public.calendar_turnovers t left join public.bookings b on b.id = t.booking_id and ${ACTIVE}
      where t.property_id = $1`,
    [propertyId],
  );
  const activeBooking = new Map(rows.filter((r) => r.booking_id).map((r) => [r.uid, { id: r.booking_id!, code: r.code! }]));
  const d = diffCheckouts(rows, current, today);
  const notify = (text: string, bookingId: string | null = null) =>
    tx.query('insert into public.notifications (user_id, booking_id, text) values ($1, $2, $3)', [cal.owner_id, bookingId, text]);

  for (const c of d.added)
    await tx.query('insert into public.calendar_turnovers (property_id, event_uid, checkout_date, same_day) values ($1, $2, $3, $4)', [propertyId, c.uid, c.date, c.sameDay]);
  // a cleaning already booked stays booked; anything else is suggested again
  for (const c of [...d.moved, ...d.returned])
    await tx.query(
      `update public.calendar_turnovers set checkout_date = $3, same_day = $4, status = $5, updated_at = $6 where property_id = $1 and event_uid = $2`,
      [propertyId, c.uid, c.date, c.sameDay, activeBooking.has(c.uid) ? 'booked' : 'suggested', at],
    );
  for (const c of d.sameDayChanged)
    await tx.query('update public.calendar_turnovers set same_day = $3, updated_at = $4 where property_id = $1 and event_uid = $2', [propertyId, c.uid, c.sameDay, at]);
  for (const k of d.gone)
    await tx.query(`update public.calendar_turnovers set status = 'gone', updated_at = $3 where property_id = $1 and event_uid = $2`, [propertyId, k.uid, at]);

  for (const c of d.moved) {
    const b = activeBooking.get(c.uid);
    if (b) await notify(`El huésped de ${cal.name} cambió su salida al ${dayMonth(c.date)}. Revisa la limpieza ${b.code}, que sigue en la fecha anterior.`, b.id);
  }
  for (const k of d.gone) {
    const b = activeBooking.get(k.uid);
    if (b) await notify(`La reserva de Airbnb de ${cal.name} con salida el ${dayMonth(k.date)} ya no está en tu calendario. Revisa si aún necesitas la limpieza ${b.code}.`, b.id);
  }
  for (const c of d.sameDayChanged) {
    const b = activeBooking.get(c.uid);
    if (b && c.sameDay) await notify(`Ahora llega un huésped a ${cal.name} el mismo día de la limpieza ${b.code} (${dayMonth(c.date)}). Avísale al limpiador por el chat.`, b.id);
  }
  const horizon = addDays(today, HORIZON_DAYS);
  const scheduled = await tx.query<{ date: string }>(`select distinct ${CHILE_DAY} date from public.bookings b where b.property_id = $1 and ${ACTIVE}`, [propertyId]);
  const covered = new Set(scheduled.map((x) => x.date));
  const fresh = [...d.added, ...d.moved, ...d.returned].filter((c) => c.date <= horizon && !activeBooking.has(c.uid) && !covered.has(c.date)).length;
  if (fresh && !firstTime) await notify(`Tu calendario de Airbnb tiene limpiezas por confirmar en ${cal.name}: ${fresh}.`);

  await tx.query('update public.property_calendars set last_attempt_at = $2, last_synced_at = $2, last_error = null where property_id = $1', [propertyId, at]);
  return fresh;
}

/** Read the calendars that are due. Called by the cron endpoint after the booking tasks. */
export async function syncDueCalendars(deps: CalendarDeps) {
  const now = nowOf(deps);
  const due = await asService(deps.sql, (tx) =>
    tx.query<{ property_id: string; url: string }>(
      `update public.property_calendars c set last_attempt_at = $1
        where c.property_id in (
          select x.property_id from public.property_calendars x join public.properties p on p.id = x.property_id
           where not p.archived and p.usage = 'short_rental' and (x.last_attempt_at is null or x.last_attempt_at <= $1::timestamptz - make_interval(mins => $2))
           order by x.last_attempt_at nulls first limit $3 for update of x skip locked)
        returning c.property_id, c.url`,
      [now.toISOString(), SYNC_EVERY_MINUTES, SYNC_BATCH],
    ),
  );
  const out = { calendars: due.length, failed: 0 };
  await Promise.all(
    due.map(async ({ property_id, url }) => {
      try {
        const current = await readCheckouts(deps, url);
        await asService(deps.sql, (tx) => applyCheckouts(tx, property_id, url, current, now, false));
      } catch (e) {
        out.failed++;
        if (!(e instanceof CalendarError)) console.error('calendar sync', property_id, e);
        const message = e instanceof CalendarError ? e.message : UNREACHABLE;
        await asService(deps.sql, (tx) => tx.query('update public.property_calendars set last_error = $3 where property_id = $1 and url = $2', [property_id, url, message])).catch((err) => console.error('calendar sync', property_id, err));
      }
    }),
  );
  return out;
}

// ───────────────────────── host actions ─────────────────────────

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const Connect = z.object({ propertyId: z.string().uuid(), url: z.string().max(500), checkoutTime: hhmm, checkinTime: hhmm });

async function ownProperty(tx: Sql, userId: string, propertyId: string) {
  const [p] = await tx.query<{ usage: string }>('select usage from public.properties where id = $1 and owner_id = $2 and not archived', [propertyId, userId]);
  if (!p) throw new DomainError('Propiedad no encontrada', 'forbidden');
  return p;
}

/** Connect a calendar, or change its link or times. An empty link keeps the current one. */
export async function connectCalendar(deps: CalendarDeps, userId: string, raw: z.input<typeof Connect>) {
  const input = Connect.parse(raw);
  if (input.checkoutTime >= input.checkinTime) throw new DomainError('La hora de llegada debe ser posterior a la de salida', 'invalid_input');
  const existing = await asService(deps.sql, async (tx) => {
    if ((await ownProperty(tx, userId, input.propertyId)).usage !== 'short_rental') throw new DomainError('Solo puedes conectar propiedades de arriendo corto', 'invalid_input');
    const [c] = await tx.query<{ url: string }>('select url from public.property_calendars where property_id = $1', [input.propertyId]);
    return c?.url;
  });
  const url = input.url.trim() ? airbnbCalendarUrl(input.url) : existing;
  if (!url) throw new DomainError('Pega el enlace de tu calendario de Airbnb (empieza con https://www.airbnb y termina en .ics)', 'invalid_input');
  const now = nowOf(deps);
  // read it before saving, so a wrong link is reported right away
  const current = await readCheckouts(deps, url);
  return asService(deps.sql, async (tx) => {
    await ownProperty(tx, userId, input.propertyId);
    await tx.query(
      `insert into public.property_calendars (property_id, url, checkout_time, checkin_time) values ($1, $2, $3, $4)
       on conflict (property_id) do update set url = excluded.url, checkout_time = excluded.checkout_time, checkin_time = excluded.checkin_time`,
      [input.propertyId, url, input.checkoutTime, input.checkinTime],
    );
    return applyCheckouts(tx, input.propertyId, url, current, now, true);
  });
}

/** Forget the link and its suggestions. Cleanings already booked are not affected. */
export function disconnectCalendar(deps: Deps, userId: string, propertyId: string) {
  return asService(deps.sql, async (tx) => {
    await ownProperty(tx, userId, propertyId);
    await tx.query('delete from public.property_calendars where property_id = $1', [propertyId]);
  });
}

/** A suggestion is open until it has a live booking; if that booking is cancelled it opens again. */
const OPEN = `(t.status = 'suggested' or (t.status = 'booked' and case
    when t.booking_id is null then t.updated_at < $NOW::timestamptz - interval '5 minutes'
    else exists (select 1 from public.bookings x where x.id = t.booking_id and x.status in ('cancelled', 'refunded')) end))`;
const openAt = (param: string) => OPEN.replace('$NOW', param);

export function skipTurnover(deps: Deps, userId: string, id: string, skip = true) {
  const now = nowOf(deps).toISOString();
  return asService(deps.sql, async (tx) => {
    const r = await tx.query(
      `update public.calendar_turnovers t set status = $3, booking_id = null, updated_at = $4 from public.properties p
        where t.id = $1 and p.id = t.property_id and p.owner_id = $2 and ${skip ? openAt('$4') : `t.status = 'skipped'`} returning t.id`,
      [id, userId, skip ? 'skipped' : 'suggested', now],
    );
    if (!r.length) throw new DomainError('Esta sugerencia ya cambió. Revisa la lista.', 'conflict');
  });
}

/** Turn a suggestion into a booking the host then pays, like any other. */
export async function approveTurnover(deps: Deps, userId: string, id: string, time?: string) {
  const start = time ? hhmm.parse(time) : undefined;
  const now = nowOf(deps).toISOString();
  // claim it first, so two clicks never create two bookings
  const t = await asService(deps.sql, async (tx) => {
    const [row] = await tx.query<{ property_id: string; checkout_date: string; same_day: boolean; checkout_time: string; checkin_time: string; comuna: string }>(
      `update public.calendar_turnovers t set status = 'booked', booking_id = null, updated_at = $3
         from public.property_calendars c join public.properties p on p.id = c.property_id
        where t.id = $1 and c.property_id = t.property_id and p.owner_id = $2 and not p.archived and ${openAt('$3')}
        returning t.property_id, t.checkout_date, t.same_day, c.checkout_time, c.checkin_time, p.comuna`,
      [id, userId, now],
    );
    if (!row) throw new DomainError('Esta sugerencia ya cambió. Revisa la lista.', 'conflict');
    // frequent clients: ask their usual cleaner first, as the booking form does
    const usual = await usualCleaner(tx, userId);
    return { ...row, cleanerId: usual?.comunas.includes(row.comuna) ? usual.id : undefined };
  });
  let created: Awaited<ReturnType<typeof createBooking>>;
  try {
    created = await createBooking(deps, userId, {
      propertyId: t.property_id,
      date: t.checkout_date,
      time: start ?? t.checkout_time,
      deadline: t.same_day ? t.checkin_time : undefined,
      type: 'turnover',
      mode: t.cleanerId ? 'direct' : 'market',
      cleanerId: t.cleanerId,
    });
  } catch (e) {
    await asService(deps.sql, (tx) => tx.query(`update public.calendar_turnovers set status = 'suggested', updated_at = $2 where id = $1 and status = 'booked' and booking_id is null`, [id, now]));
    throw e;
  }
  await asService(deps.sql, async (tx) => {
    await tx.query("update public.calendar_turnovers set status = 'booked', booking_id = $2 where id = $1", [id, created.id]);
    await tx.query(`update public.bookings set source = 'ical' where id = $1`, [created.id]);
  });
  return created;
}

// ───────────────────────── reads ─────────────────────────

export interface CalendarProperty {
  id: string;
  name: string;
  comuna: string;
  connected: boolean;
  checkout_time: string;
  checkin_time: string;
  last_synced_at: string | null;
  last_error: string | null;
}
/** The cleaner a frequent client's suggestions are offered to first, and where they work. */
async function usualCleaner(tx: Sql, userId: string): Promise<{ id: string; comunas: string[] } | null> {
  const [level] = await tx.query<{ client_level: string }>('select client_level from public.profiles where id = $1', [userId]);
  const id = level?.client_level === 'basic' ? null : await regularCleaner(tx, userId);
  if (!id) return null;
  const [c] = await tx.query<{ comunas: string[] }>('select comunas from public.cleaner_profiles where user_id = $1 and invited_by is null', [id]);
  return c ? { id, comunas: c.comunas } : null;
}

export interface SuggestedTurnover {
  id: string;
  property_id: string;
  property_name: string;
  date: string;
  same_day: boolean;
  status: Extract<TurnoverStatus, 'suggested' | 'skipped' | 'booked'>;
  time: string;
  /** when the next guest arrives, if it is the same day */
  deadline: string | null;
  total: number;
  /** Naki's fee, included in the total */
  fee: number;
  duration: number;
  urgent: boolean;
  /** far enough ahead to schedule now and pay later */
  payLater: boolean;
  /** code of another cleaning the host already has there that day */
  already: string | null;
  booking: { id: string; code: string; unpaid: boolean; payLater: boolean; otherDate: boolean } | null;
}

/** Everything the host's calendar page needs. The link itself is never sent to the browser. Null: not available yet. */
export async function hostCalendar(deps: Deps, userId: string): Promise<{ properties: CalendarProperty[]; turnovers: SuggestedTurnover[] } | null> {
  const now = nowOf(deps);
  const today = chileParts(now).date;
  try {
    return await asService(deps.sql, async (tx) => {
      const properties = await tx.query<CalendarProperty>(
        `select p.id, p.name, p.comuna, c.property_id is not null connected, coalesce(c.checkout_time, '11:00') checkout_time, coalesce(c.checkin_time, '15:00') checkin_time,
                c.last_synced_at, c.last_error
           from public.properties p left join public.property_calendars c on c.property_id = p.id
          where p.owner_id = $1 and not p.archived and p.usage = 'short_rental' order by p.created_at`,
        [userId],
      );
      const rows = await tx.query(
        `select t.id, t.property_id, t.checkout_date, t.same_day, t.status, ${openAt('$4')} open, c.checkout_time, c.checkin_time,
                p.name, p.comuna, p.sqm, p.beds, p.baths, p.equipment_by, b.id booking_id, b.code, b.payment_state, b.starts_at, dup.code already_code
           from public.calendar_turnovers t join public.property_calendars c on c.property_id = t.property_id join public.properties p on p.id = t.property_id
           left join public.bookings b on b.id = t.booking_id and b.status not in ('cancelled', 'refunded')
           left join lateral (select x.code from public.bookings x where x.property_id = t.property_id and x.id is distinct from b.id and x.status not in ('cancelled', 'refunded')
                                and to_char(x.starts_at at time zone 'America/Santiago', 'YYYY-MM-DD') = t.checkout_date limit 1) dup on true
          where p.owner_id = $1 and not p.archived and p.usage = 'short_rental' and t.status <> 'gone' and t.checkout_date between $2 and $3
          order by t.checkout_date, p.name limit 200`,
        [userId, today, addDays(today, HORIZON_DAYS), now.toISOString()],
      );
      const settings = await loadSettings(tx);
      const usual = await usualCleaner(tx, userId);
      const usualIsKnown = !!usual && (await isKnownCleaner(tx, userId, usual.id, settings));
      const turnovers = rows.map((r): SuggestedTurnover => {
        const price = quote(
          { property: { sqm: r.sqm, beds: r.beds, baths: r.baths }, type: 'turnover', extras: [], equipmentBy: r.equipment_by, mode: 'market', recurrence: 'none', startsAt: chileToUtc(r.checkout_date, r.checkout_time), now, knownCleaner: usualIsKnown && usual!.comunas.includes(r.comuna) },
          settings,
        );
        return {
          id: r.id,
          property_id: r.property_id,
          property_name: r.name,
          date: r.checkout_date,
          same_day: r.same_day,
          status: r.open ? 'suggested' : r.status,
          time: r.checkout_time,
          deadline: r.same_day ? r.checkin_time : null,
          total: price.total,
          fee: price.fee,
          duration: price.durationHours,
          urgent: price.urgent,
          payLater: isPayLater(chileToUtc(r.checkout_date, r.checkout_time), now, settings),
          already: r.already_code ?? null,
          booking: r.booking_id ? { id: r.booking_id, code: r.code, unpaid: r.payment_state === 'pending', payLater: isPayLater(r.starts_at, now, settings), otherDate: chileParts(new Date(r.starts_at)).date !== r.checkout_date } : null,
        };
      });
      return { properties, turnovers };
    });
  } catch (e) {
    if (isMissingTable(e)) return null;
    throw e;
  }
}
