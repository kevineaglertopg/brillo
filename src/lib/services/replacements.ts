/**
 * When a cleaner drops out, the job is offered to one person at a time, best match first.
 * The job also stays in the open list, so asking in order never delays someone who wants it now.
 * When nobody answers, every cleaner in the area is told, and the existing guarantee (bonus,
 * then full refund) takes over.
 */
import { DomainError, MAX_OFFERS, CONDUCT_VERSION, offerMinutes } from '@/core';
import { asService, isMissingTable, type Sql } from '@/lib/db/sql';
import { notifyCleanersOfOpenJob, type BookingRow, type Deps } from './bookings';
import { formatChile } from './time';

const nowOf = (d: Deps) => (d.now ? d.now() : new Date());

/** Same host first, then reliability and rating. Skips anyone already asked, busy, or who left this job before. */
const NEXT = `
  select c.user_id from public.cleaner_profiles c join public.profiles p on p.id = c.user_id
   where c.verification_status = 'verified' and not p.suspended and c.conduct_version = $4 and $2 = any(c.comunas)
     and (c.invited_by is null or c.invited_by = $3)
     and not exists (select 1 from public.replacement_offers o where o.booking_id = $1 and o.cleaner_id = c.user_id)
     and not exists (select 1 from public.cleaner_incidents i where i.booking_id = $1 and i.cleaner_id = c.user_id and not i.excused)
     and not exists (select 1 from public.bookings x join public.bookings b on b.id = $1
                      where x.cleaner_id = c.user_id and x.id <> b.id and x.status in ('accepted', 'in_progress')
                        and tstzrange(x.starts_at, coalesce(x.deadline_at, x.starts_at + make_interval(mins => ((x.price->>'durationHours')::numeric * 60)::int)))
                         && tstzrange(b.starts_at, b.starts_at + make_interval(mins => ((b.price->>'durationHours')::numeric * 60)::int)))
   order by (select count(*) from public.bookings h where h.cleaner_id = c.user_id and h.client_id = $3 and h.status = 'completed') desc,
            coalesce(c.reliability_pct, 90) desc, c.rating_avg desc, c.jobs_completed desc, c.user_id limit 1`;

async function offerNext(tx: Sql, b: BookingRow, now: Date): Promise<'offered' | 'everyone'> {
  const [{ n }] = await tx.query<{ n: number }>(`select count(*)::int n from public.replacement_offers where booking_id = $1 and status <> 'closed'`, [b.id]);
  const minutes = offerMinutes((new Date(b.starts_at).getTime() - now.getTime()) / 3_600_000);
  const [next] = minutes && n < MAX_OFFERS ? await tx.query<{ user_id: string }>(NEXT, [b.id, b.comuna, b.client_id, CONDUCT_VERSION]) : [];
  if (!next) {
    await notifyCleanersOfOpenJob(tx, b);
    await tx.query('insert into public.booking_events (booking_id, text) values ($1, $2)', [b.id, 'Reemplazo: avisamos a todos los limpiadores de la comuna']);
    return 'everyone';
  }
  const until = new Date(now.getTime() + minutes * 60_000);
  await tx.query('insert into public.replacement_offers (booking_id, cleaner_id, position, expires_at) values ($1,$2,$3,$4)', [b.id, next.user_id, n + 1, until.toISOString()]);
  const time = formatChile(until, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  await tx.query('insert into public.notifications (user_id, booking_id, text) values ($1,$2,$3)', [
    next.user_id, b.id, `Te ofrecemos primero el turno ${b.code} en ${b.comuna}. Acéptalo antes de las ${time}; después le avisamos a otra persona.`]);
  await tx.query('insert into public.booking_events (booking_id, text) values ($1, $2)', [b.id, `Reemplazo: turno ofrecido a la persona n.º ${n + 1} de la lista`]);
  return 'offered';
}

const isOpen = (b: BookingRow | undefined) => !!b && b.status === 'open' && ['authorized', 'captured'].includes(b.payment_state);

/** Called right after `leftBy` cancels or declines. */
export async function startReplacement(deps: Deps, bookingId: string, leftBy: string) {
  const now = nowOf(deps);
  await asService(deps.sql, async (tx) => {
    const [b] = await tx.query<BookingRow>('select * from public.bookings where id = $1 for update', [bookingId]);
    if (!isOpen(b)) return;
    await tx.query(`update public.replacement_offers set status = 'closed', updated_at = now() where booking_id = $1 and status = 'offered'`, [bookingId]);
    // whoever left is recorded, so they are not asked again for this job
    await tx.query(
      `insert into public.replacement_offers (booking_id, cleaner_id, position, status, expires_at) values ($1,$2,0,'closed',$3)
       on conflict (booking_id, cleaner_id) do update set status = 'declined', updated_at = now()`, [bookingId, leftBy, now.toISOString()]);
    await offerNext(tx, b, now);
  });
}

/** Moves every waiting offer forward: taken, closed, or on to the next person. */
export async function advanceReplacements(deps: Deps) {
  const now = nowOf(deps);
  const waiting = await asService(deps.sql, (tx) => tx.query<{ booking_id: string }>(
    `select o.booking_id from public.replacement_offers o join public.bookings b on b.id = o.booking_id
      where o.status = 'offered' and (o.expires_at <= $1 or b.status <> 'open') limit 100`, [now.toISOString()]));
  for (const { booking_id: id } of waiting)
    await asService(deps.sql, async (tx) => {
      const [b] = await tx.query<BookingRow>('select * from public.bookings where id = $1 for update', [id]);
      const [o] = await tx.query<{ id: string; cleaner_id: string; expires_at: string }>(`select * from public.replacement_offers where booking_id = $1 and status = 'offered'`, [id]);
      if (!o) return;
      const set = (s: string) => tx.query('update public.replacement_offers set status = $2, updated_at = now() where id = $1', [o.id, s]);
      if (!isOpen(b)) return void (await set(b.cleaner_id === o.cleaner_id ? 'accepted' : 'closed'));
      if (new Date(o.expires_at) > now) return;
      await set('expired');
      await offerNext(tx, b, now);
    });
  return waiting.length;
}

/** "I can't": the next person is asked right away. */
export async function declineOffer(deps: Deps, cleanerId: string, offerId: string) {
  const now = nowOf(deps);
  await asService(deps.sql, async (tx) => {
    const [o] = await tx.query<{ booking_id: string }>('select booking_id from public.replacement_offers where id = $1 and cleaner_id = $2', [offerId, cleanerId]);
    // the booking is always locked first, like everywhere else
    const [b] = o ? await tx.query<BookingRow>('select * from public.bookings where id = $1 for update', [o.booking_id]) : [];
    const [mine] = o ? await tx.query(`update public.replacement_offers set status = 'declined', updated_at = now() where id = $1 and status = 'offered' returning id`, [offerId]) : [];
    if (!mine) throw new DomainError('Ese ofrecimiento ya no está vigente', 'invalid_state');
    if (isOpen(b)) await offerNext(tx, b!, now);
  });
}

export async function myOffers(sql: Sql, cleanerId: string, now = new Date()) {
  try {
    return await asService(sql, (tx) => tx.query<{ id: string; booking_id: string; code: string; comuna: string; starts_at: string; pay: number; expires_at: string }>(
      `select o.id, b.id booking_id, b.code, b.comuna, b.starts_at, b.cleaner_pay + b.bonus pay, o.expires_at
         from public.replacement_offers o join public.bookings b on b.id = o.booking_id
        where o.cleaner_id = $1 and o.status = 'offered' and o.expires_at > $2 and b.status = 'open' order by o.expires_at`, [cleanerId, now.toISOString()]));
  } catch (e) {
    if (isMissingTable(e)) return [];
    throw e;
  }
}
