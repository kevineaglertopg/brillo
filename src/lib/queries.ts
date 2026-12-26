import 'server-only';
import { cache } from 'react';
import type { BookingMode, BookingStatus, ClientLevel } from '@/core/types';
import { CONDUCT_VERSION } from '@/core/conduct';
import { loadSettings, regularCleaner } from './services/bookings';
import { getSql } from './db/postgres';
import { asService, asUser } from './db/sql';

/** All reads run as the user, so Postgres RLS decides what they can see. */
const userQuery = <T,>(uid: string, text: string, params: unknown[] = []) => asUser(getSql(), uid, (tx) => tx.query<T>(text, params));

/** Business rules, read once per request. */
export const platformSettings = cache(() => asService(getSql(), loadSettings));

export interface BookingListItem {
  id: string;
  code: string;
  status: BookingStatus;
  payment_state: string;
  starts_at: string;
  cleaning_type: string;
  comuna: string;
  total: number;
  cleaner_pay: number;
  bonus: number;
  property_name: string;
  cleaner_name: string | null;
  client_name: string | null;
  review_deadline: string | null;
  mode: string;
  usage: 'short_rental' | 'home' | 'office';
}

const LIST_SELECT = `
  select b.id, b.code, b.status, b.payment_state, b.starts_at, b.cleaning_type, b.comuna, b.total, b.cleaner_pay, b.bonus,
         b.review_deadline, b.mode, p.usage, p.name property_name, k.full_name cleaner_name, c.full_name client_name
    from public.bookings b
    join public.properties p on p.id = b.property_id
    left join public.profiles k on k.id = b.cleaner_id
    left join public.profiles c on c.id = b.client_id`;

export function myBookings(uid: string, role: string) {
  if (role !== 'client' && role !== 'cleaner') return userQuery<BookingListItem>(uid, `${LIST_SELECT} order by b.starts_at desc limit 200`);
  return userQuery<BookingListItem>(uid, `${LIST_SELECT} where ${role === 'client' ? 'b.client_id' : 'b.cleaner_id'} = $1 order by b.starts_at desc limit 200`, [uid]);
}

export function openJobs(uid: string) {
  return userQuery<BookingListItem & { sqm: number; beds: number; baths: number; extras: string[]; duration: number }>(
    uid,
    `select b.id, b.code, b.status, b.payment_state, b.starts_at, b.cleaning_type, b.comuna, b.total, b.cleaner_pay, b.bonus, b.review_deadline, b.mode,
            p.usage, p.name property_name, null cleaner_name, c.full_name client_name, p.sqm, p.beds, p.baths, b.extras,
            (b.price->>'durationHours')::float duration
       from public.bookings b join public.properties p on p.id = b.property_id left join public.profiles c on c.id = b.client_id
      where b.status = 'open' and b.starts_at > now() - case when b.bonus > 0 then interval '12 hours' else interval '0' end
        and not exists (select 1 from public.cleaner_incidents i where i.booking_id = b.id and i.cleaner_id = $1 and not i.excused)
      order by (b.bonus > 0) desc, b.starts_at limit 100`,
    [uid],
  );
}

export function myRequests(uid: string) {
  return userQuery<BookingListItem>(uid, `${LIST_SELECT} where b.status = 'requested' and b.cleaner_id = $1 and b.payment_state in ('authorized','captured') order by b.starts_at`, [uid]);
}

export function myProperties(uid: string) {
  return userQuery<{ id: string; name: string; comuna: string; kind: string; usage: 'short_rental' | 'home' | 'office'; sqm: number; beds: number; baths: number; notes: string; equipment_by: string; address: string | null; instructions: string | null; bookings: number; active: number }>(
    uid,
    `select p.*, a.address, a.instructions, (select count(*)::int from public.bookings b where b.property_id = p.id) bookings,
            (select count(*)::int from public.bookings b where b.property_id = p.id and b.status not in ('completed', 'cancelled', 'refunded')) active
       from public.properties p left join public.property_access a on a.property_id = p.id
      where p.owner_id = $1 and not p.archived order by p.created_at`,
    [uid],
  );
}

/** Client's level, prepay flag and, for Plus/Pro, their fixed cleaner ("limpiadora fija"). */
export function clientPerks(uid: string) {
  return asService(getSql(), async (tx) => {
    const [p] = await tx.query<{ client_level: ClientLevel; prepay_enabled: boolean }>('select client_level, prepay_enabled from public.profiles where id = $1', [uid]);
    const level = p?.client_level ?? 'basic';
    const fixedCleanerId = level === 'basic' ? null : await regularCleaner(tx, uid);
    return { level, prepayEnabled: p?.prepay_enabled ?? false, fixedCleanerId, settings: await loadSettings(tx) };
  });
}

/** Money already settled: what a client ended up paying, or what a cleaner earned (after refunds, with tips and compensations). */
export async function settledTotal(uid: string, role: 'client' | 'cleaner') {
  const [r] = await asService(getSql(), (tx) =>
    tx.query<{ total: number }>(
      role === 'client'
        ? `select coalesce(sum(case l.type when 'client_charge' then l.amount when 'tip' then l.amount when 'client_refund' then -l.amount else 0 end), 0)::int total
             from public.ledger_entries l join public.bookings b on b.id = l.booking_id where b.client_id = $1`
        : `select coalesce(sum(l.amount), 0)::int total
             from public.ledger_entries l join public.bookings b on b.id = l.booking_id where b.cleaner_id = $1 and l.type in ('cleaner_payout', 'tip')`,
      [uid],
    ),
  );
  return r?.total ?? 0;
}

/** A cleaner's track record and payouts on their way, for the loyalty card in their profile. */
export function cleanerEarnings(uid: string) {
  return asService(getSql(), async (tx) => {
    const [r] = await tx.query<{ jobs_completed: number; reliability_pct: number | null; rating_avg: string; rating_count: number }>(
      'select jobs_completed, reliability_pct, rating_avg, rating_count from public.cleaner_profiles where user_id = $1', [uid]);
    const pending = await tx.query<{ amount: number; created_at: string; booking_code: string }>(
      `select o.amount, o.created_at, b.code booking_code from public.payment_ops o join public.bookings b on b.id = o.booking_id
        where o.op = 'payout' and o.status = 'pending' and o.recipient_id = $1 order by o.created_at`, [uid]);
    const [month] = await tx.query<{ saved: number }>(
      `select coalesce(sum(((b.price->>'listCommissionPct')::numeric - (b.price->>'commissionPct')::numeric) * (b.price->>'service')::numeric), 0)::int saved
         from public.bookings b where b.cleaner_id = $1 and b.status = 'completed' and b.updated_at > now() - interval '30 days'
          and b.price ? 'listCommissionPct'`, [uid]);
    return { record: r ?? null, pending, savedLast30: month?.saved ?? 0 };
  });
}

export async function bookingDetail(uid: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return asUser(getSql(), uid, async (tx) => {
    const [b] = await tx.query<Record<string, any>>(
      `select b.*, p.name property_name, p.kind, p.usage, p.sqm, p.beds, p.baths, p.notes property_notes, p.owner_id,
              k.full_name cleaner_name, c.full_name client_name,
              cp.rating_avg cleaner_rating, cp.rating_count cleaner_reviews, cp.jobs_completed cleaner_jobs, cp.reliability_pct cleaner_reliability,
              (cp.background_checked and (cp.background_checked_at is null or cp.background_checked_at > now() - interval '12 months')) cleaner_record_checked
         from public.bookings b join public.properties p on p.id = b.property_id
         left join public.profiles k on k.id = b.cleaner_id
         left join public.profiles c on c.id = b.client_id
         left join public.cleaner_profiles cp on cp.user_id = b.cleaner_id
        where b.id = $1`,
      [id],
    );
    if (!b) return null;
    const [access] = await tx.query<{ address: string; instructions: string }>('select address, instructions from public.property_access where property_id = $1', [b.property_id]);
    const tasks = await tx.query<{ id: string; zone: string; label: string; done: boolean }>('select id, zone, label, done from public.booking_tasks where booking_id = $1 order by position', [id]);
    const photos = await tx.query<{ id: string; kind: string; storage_path: string; created_at: string }>('select id, kind, storage_path, created_at from public.booking_photos where booking_id = $1 order by created_at', [id]);
    const events = await tx.query<{ text: string; created_at: string }>('select text, created_at from public.booking_events where booking_id = $1 order by id', [id]);
    const messages = await tx.query<{ id: number; author_id: string; body: string; created_at: string; author: string }>(
      'select m.id, m.author_id, m.body, m.created_at, p.full_name author from public.booking_messages m join public.profiles p on p.id = m.author_id where booking_id = $1 order by m.id', [id]);
    const thread = await tx.query<{ author_role: string; kind: string; refund_pct: number | null; body: string; created_at: string }>(
      'select author_role, kind, refund_pct, body, created_at from public.dispute_messages where booking_id = $1 order by id', [id]);
    const ledger = await tx.query<{ type: string; amount: number; description: string; created_at: string }>(
      'select type, amount, description, created_at from public.ledger_entries where booking_id = $1 order by id', [id]);
    const [review] = await tx.query<{ rating: number; comment: string }>('select rating, comment from public.reviews where booking_id = $1', [id]);
    return { b, access: access ?? null, tasks, photos, events, messages, thread, ledger, review: review ?? null };
  });
}

export function notificationsFor(uid: string) {
  return userQuery<{ id: number; text: string; booking_id: string | null; read_at: string | null; created_at: string }>(
    uid, 'select id, text, booking_id, read_at, created_at from public.notifications where user_id = $1 order by id desc limit 100', [uid]);
}

export function markAllRead(uid: string) {
  return userQuery(uid, 'update public.notifications set read_at = now() where user_id = $1 and read_at is null', [uid]);
}

export function disputeQueue(uid: string) {
  return userQuery<BookingListItem & { dispute: any }>(uid, `${LIST_SELECT.replace('b.mode,', 'b.mode, b.dispute,')} where b.status = 'disputed' order by (b.dispute->>'escalated')::boolean desc, (b.client_level = 'pro') desc, b.updated_at`);
}

export function verifiedCleaners(uid: string, comuna?: string) {
  return userQuery<{ user_id: string; full_name: string; rating_avg: string; rating_count: number; jobs_completed: number; reliability_pct: number | null; comunas: string[]; bio: string; invited_by: string | null; record_checked: boolean }>(
    uid,
    `select c.user_id, p.full_name, c.rating_avg, c.rating_count, c.jobs_completed, c.reliability_pct, c.comunas, c.bio, c.invited_by,
            (c.background_checked and (c.background_checked_at is null or c.background_checked_at > now() - interval '12 months')) record_checked
       from public.cleaner_profiles c join public.profiles p on p.id = c.user_id
      where c.verification_status = 'verified' and not p.suspended and ($2::text is null or $2 = any(c.comunas))
        and (c.invited_by is null or c.invited_by = $1)
      order by coalesce(c.reliability_pct, 100) desc, c.rating_avg desc, c.jobs_completed desc limit 50`,
    [uid, comuna ?? null],
  );
}

export function cleanerProfile(uid: string) {
  return userQuery<Record<string, any>>(uid, 'select c.*, pp.phone, pp.rut from public.cleaner_profiles c left join public.profile_private pp on pp.user_id = c.user_id where c.user_id = $1', [uid]).then((r) => r[0] ?? null);
}

/** Admin-only aggregates (caller must already be checked as admin/support). */
export function adminOverview() {
  return asService(getSql(), async (tx) => {
    const [kpi] = await tx.query<Record<string, number>>(
      `select
         count(*) filter (where status in ('open','requested') and payment_state in ('authorized','captured'))::int open_jobs,
         count(*) filter (where status in ('accepted','in_progress'))::int active,
         count(*) filter (where status = 'submitted')::int in_review,
         count(*) filter (where status = 'disputed')::int disputes,
         count(*) filter (where status = 'completed')::int completed,
         coalesce(sum(total) filter (where status = 'completed'), 0)::int gmv
       from public.bookings`);
    const [rev] = await tx.query<{ revenue: number; held: number }>(
      `select coalesce(sum(amount) filter (where type = 'platform_revenue'), 0)::int - coalesce(sum(amount) filter (where type = 'platform_bonus_cost'), 0)::int revenue,
              (select coalesce(sum(total),0)::int from public.bookings where payment_state in ('authorized', 'captured') and status not in ('cancelled','completed','refunded')) held
         from public.ledger_entries`);
    const payouts = await tx.query<{ id: string; amount: number; recipient_id: string; full_name: string; rut: string | null; booking_code: string; created_at: string }>(
      `select o.id, o.amount, o.recipient_id, p.full_name, pp.rut, b.code booking_code, o.created_at
         from public.payment_ops o join public.profiles p on p.id = o.recipient_id
         left join public.profile_private pp on pp.user_id = o.recipient_id
         join public.bookings b on b.id = o.booking_id
        where o.op = 'payout' and o.status = 'pending' order by p.full_name, o.created_at`);
    const failedOps = await tx.query<{ id: string; op: string; amount: number | null; last_error: string; booking_code: string; booking_id: string }>(
      `select o.id, o.op, o.amount, o.last_error, b.code booking_code, b.id booking_id from public.payment_ops o join public.bookings b on b.id = o.booking_id
        where o.status = 'failed' or (o.status = 'pending' and o.attempts > 0) order by o.updated_at desc limit 50`);
    const cleaners = await tx.query<{ user_id: string; full_name: string; email: string; verification_status: string; id_verified: boolean; selfie_verified: boolean; background_checked: boolean; background_checked_at: string | null; minors_registry_checked: boolean; references_checked: boolean; payout_ready: boolean; incidents: number; faults: number; reliability_pct: number | null; jobs_completed: number; rating_avg: string; suspended: boolean; conduct_ok: boolean }>(
      `select c.user_id, p.full_name, u.email, c.verification_status, (c.conduct_version = $1) conduct_ok, c.id_verified, c.selfie_verified, c.background_checked, to_char(c.background_checked_at, 'YYYY-MM-DD') background_checked_at, c.minors_registry_checked, c.references_checked, c.payout_ready, c.jobs_completed, c.rating_avg, p.suspended, c.reliability_pct,
              (select count(*)::int from public.cleaner_incidents i where i.cleaner_id = c.user_id and not i.excused) incidents,
              (select count(*)::int from public.incident_reports r join public.bookings b on b.id = r.booking_id
                where b.cleaner_id = c.user_id and r.outcome in ('hidden_damage', 'theft', 'intentional')) faults
         from public.cleaner_profiles c join public.profiles p on p.id = c.user_id join public.user_directory u on u.id = c.user_id
        order by (c.verification_status = 'verified'), p.created_at desc`, [CONDUCT_VERSION]);
    const auditRows = await tx.query<{ action: string; detail: string; created_at: string; full_name: string | null }>(
      `select a.action, a.detail, a.created_at, p.full_name from public.audit_log a left join public.profiles p on p.id = a.actor_id order by a.id desc limit 30`);
    const transfers = await tx.query<{ id: string; amount: number; created_at: string; booking_id: string; booking_code: string; status: string; client_name: string }>(
      `select p.id, p.amount, p.created_at, b.id booking_id, b.code booking_code, b.status, c.full_name client_name
         from public.payments p join public.bookings b on b.id = p.booking_id join public.profiles c on c.id = b.client_id
        where p.provider = 'transfer' and p.state = 'pending' order by p.created_at`);
    const manualRefunds = await tx.query<{ id: string; amount: number; booking_id: string; booking_code: string; client_name: string; created_at: string }>(
      `select o.id, o.amount, b.id booking_id, b.code booking_code, c.full_name client_name, o.created_at
         from public.payment_ops o join public.bookings b on b.id = o.booking_id join public.profiles c on c.id = b.client_id
        where o.op = 'refund' and o.status = 'manual' order by o.created_at`);
    const [levels] = await tx.query<{ plus: number; pro: number }>(
      `select count(*) filter (where client_level = 'plus')::int plus, count(*) filter (where client_level = 'pro')::int pro from public.profiles where role = 'client'`);
    const prepayAccounts = await tx.query<{ id: string; full_name: string; email: string; client_level: string }>(
      `select p.id, p.full_name, u.email, p.client_level from public.profiles p join public.user_directory u on u.id = p.id where p.prepay_enabled order by p.full_name`);
    const [s] = await tx.query<{ settings: Record<string, number> }>('select settings from public.platform_settings where id = 1');
    const churnMinJobs = Number(s?.settings?.churnMinJobs ?? 3);
    const churnAlertDays = Number(s?.settings?.churnAlertDays ?? 21);
    // host–cleaner pairs that worked together repeatedly and then stopped booking: possible arrangement outside the app
    const quietPairs = await tx.query<{ client_id: string; cleaner_id: string; client_name: string; cleaner_name: string; jobs: number; last_at: string }>(
      `select b.client_id, b.cleaner_id, c.full_name client_name, k.full_name cleaner_name, count(*)::int jobs, max(b.starts_at) last_at
         from public.bookings b join public.profiles c on c.id = b.client_id join public.profiles k on k.id = b.cleaner_id
        where b.status = 'completed' and b.cleaner_id is not null
        group by b.client_id, b.cleaner_id, c.full_name, k.full_name
       having count(*) >= $1 and max(b.starts_at) < now() - make_interval(days => $2)
          and not exists (select 1 from public.bookings x where x.client_id = b.client_id and x.created_at > now() - make_interval(days => $2))
        order by count(*) desc limit 30`,
      [churnMinJobs, churnAlertDays]);
    return { kpi, rev, payouts, failedOps, cleaners, audit: auditRows, transfers, manualRefunds, levels, prepayAccounts, quietPairs, churnAlertDays };
  });
}

/** The host's own pending bank transfer for a booking (caller must check ownership). */
export async function pendingTransfer(bookingId: string) {
  const [row] = await asService(getSql(), (tx) =>
    tx.query<{ amount: number; created_at: string }>(
      `select amount, created_at from public.payments where booking_id = $1 and provider = 'transfer' and state = 'pending'`, [bookingId]),
  );
  return row ?? null;
}

/** Recent cleaner incidents (late cancellations, no-shows) for support to review or excuse. */
export function recentIncidents(uid: string) {
  return userQuery<{ id: number; kind: string; excused: boolean; note: string; created_at: string; cleaner_name: string; booking_id: string | null; booking_code: string | null }>(
    uid,
    `select i.id, i.kind, i.excused, i.note, i.created_at, p.full_name cleaner_name, i.booking_id, b.code booking_code
       from public.cleaner_incidents i join public.profiles p on p.id = i.cleaner_id left join public.bookings b on b.id = i.booking_id
      order by i.created_at desc limit 30`,
  );
}

export interface IncidentReportRow {
  id: number;
  booking_id: string;
  reporter_role: 'client' | 'cleaner';
  kind: string;
  outcome?: string | null;
  compensation_clp?: number | null;
  detail: string;
  status: 'open' | 'closed';
  resolution: string | null;
  created_at: string;
}

/** Incident reports of one booking that the user may see (their own; staff see all). RLS decides. */
export function bookingIncidents(uid: string, bookingId: string) {
  return userQuery<IncidentReportRow>(
    uid,
    'select id, booking_id, reporter_role, kind, detail, status, resolution, outcome, compensation_clp, created_at from public.incident_reports where booking_id = $1 order by id',
    [bookingId],
  );
}

/** Open safety reports for Support, most serious first. */
export function openIncidentReports(uid: string) {
  return userQuery<IncidentReportRow & { booking_code: string; mode: BookingMode; reporter_name: string; cleaner_name: string | null; client_name: string }>(
    uid,
    `select r.id, r.booking_id, r.reporter_role, r.kind, r.detail, r.status, r.resolution, r.created_at,
            b.code booking_code, b.mode, rp.full_name reporter_name, k.full_name cleaner_name, c.full_name client_name
       from public.incident_reports r join public.bookings b on b.id = r.booking_id
       join public.profiles rp on rp.id = r.reporter_id join public.profiles c on c.id = b.client_id
       left join public.profiles k on k.id = b.cleaner_id
      where r.status = 'open'
      order by (r.kind in ('missing_item', 'safety')) desc, r.created_at`,
  );
}
