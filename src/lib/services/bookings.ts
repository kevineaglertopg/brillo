/**
 * Booking application service: the only code path that changes bookings.
 * It loads state, runs the pure domain state machine, and persists the result
 * atomically (apply_booking_transition). Payment instructions go to an outbox
 * (payment_ops) and are executed after commit, with retries.
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  DEFAULT_SETTINGS,
  DomainError,
  EXTRAS,
  extrasFor,
  SYSTEM,
  buildChecklist,
  commissionFor,
  dueSystemAction,
  isPayLater,
  payLaterDates,
  levelUpMessage,
  nextClientLevel,
  withPrepay,
  conductAccepted,
  maskContacts,
  type ClientLevel,
  quote,
  transition,
  type Actor,
  type BookingAction,
  type BookingState,
  type PlatformSettings,
  type TransitionResult,
} from '@/core';
import { asService, asUser, isVersionConflict, VersionConflictError, type Sql } from '@/lib/db/sql';
import { PaymentError, type PaymentProvider } from '@/lib/payments/types';
import { chileToUtc, formatChile, payoutDueAt, payoutPromise } from './time';


export interface Deps {
  sql: Sql;
  /** provider for NEW payments */
  payments: PaymentProvider;
  /** providers by name, for operations on existing payments (each payment keeps the provider it was created with) */
  providers?: Record<string, PaymentProvider>;
  now?: () => Date;
}
const nowOf = (d: Deps) => (d.now ? d.now() : new Date());

// ───────────────────────── helpers ─────────────────────────

export async function loadSettings(tx: Sql): Promise<PlatformSettings> {
  const [row] = await tx.query<{ settings: Partial<PlatformSettings> }>('select settings from public.platform_settings where id = 1');
  return { ...DEFAULT_SETTINGS, ...(row?.settings ?? {}) };
}

export type BookingRow = Record<string, any> & { id: string; version: number; client_id: string; cleaner_id: string | null };

export function rowToState(r: BookingRow): BookingState {
  const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
  return {
    id: r.id,
    clientId: r.client_id,
    cleanerId: r.cleaner_id,
    mode: r.mode,
    status: r.status,
    payment: r.payment_state,
    startsAt: iso(r.starts_at)!,
    price: r.price,
    bonus: r.bonus,
    tip: r.tip,
    submittedAt: iso(r.submitted_at),
    reviewDeadline: iso(r.review_deadline),
    checkedInAt: iso(r.checked_in_at),
    dispute: r.dispute ?? null,
    clientLevel: r.client_level ?? 'basic',
  };
}

async function getActor(tx: Sql, userId: string): Promise<Actor> {
  const [u] = await tx.query<{ role: Actor['role']; suspended: boolean; verification_status: string | null; invited_by: string | null }>(
    `select p.role, p.suspended, c.verification_status, c.invited_by
       from public.profiles p left join public.cleaner_profiles c on c.user_id = p.id where p.id = $1`,
    [userId],
  );
  if (!u) throw new DomainError('Usuario no encontrado', 'forbidden');
  if (u.suspended) throw new DomainError('Tu cuenta está suspendida. Contacta a Soporte.', 'forbidden');
  return { id: userId, role: u.role, verified: u.verification_status === 'verified', invitedBy: u.invited_by };
}

export async function staffIds(tx: Sql): Promise<string[]> {
  const rows = await tx.query<{ id: string }>(`select id from public.profiles where role in ('support', 'admin') and not suspended`);
  return rows.map((r) => r.id);
}

export async function audit(tx: Sql, actorId: string | null, action: string, detail = '') {
  await tx.query('insert into public.audit_log (actor_id, action, detail) values ($1, $2, $3)', [actorId, action, detail.slice(0, 500)]);
}

// ───────────────────────── create ─────────────────────────

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const CreateBookingInput = z.object({
  propertyId: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: hhmm,
  deadline: hhmm.optional(),
  type: z.enum(['turnover', 'deep']),
  extras: z.array(z.enum(Object.keys(EXTRAS) as [keyof typeof EXTRAS, ...(keyof typeof EXTRAS)[]])).max(10).default([]),
  equipmentBy: z.enum(['client', 'cleaner']).optional(),
  mode: z.enum(['market', 'direct', 'byoc']).default('market'),
  cleanerId: z.string().uuid().optional(),
  recurrence: z.enum(['none', 'weekly', 'biweekly', 'monthly']).default('none'),
  notes: z.string().max(2000).default(''),
});
export type CreateBookingInput = z.input<typeof CreateBookingInput>;

export async function createBooking(deps: Deps, userId: string, raw: CreateBookingInput) {
  const input = CreateBookingInput.parse(raw);
  const now = nowOf(deps);
  return asService(deps.sql, async (tx) => {
    const actor = await getActor(tx, userId);
    if (actor.role !== 'client') throw new DomainError('Solo los anfitriones pueden crear reservas', 'forbidden');
    const [p] = await tx.query(`select * from public.properties where id = $1 and owner_id = $2 and not archived`, [input.propertyId, userId]);
    if (!p) throw new DomainError('Propiedad no encontrada', 'forbidden');

    const startsAt = chileToUtc(input.date, input.time);
    const hoursAhead = (startsAt.getTime() - now.getTime()) / 3_600_000;
    if (hoursAhead < 2) throw new DomainError('La limpieza debe programarse con al menos 2 horas de anticipación', 'invalid_input');
    if (hoursAhead > 24 * 120) throw new DomainError('Solo puedes reservar hasta 120 días en adelante', 'invalid_input');
    const deadlineAt = input.deadline ? chileToUtc(input.date, input.deadline) : null;
    if (deadlineAt && deadlineAt <= startsAt) throw new DomainError('La hora límite debe ser posterior al inicio', 'invalid_input');

    const settings = await loadSettings(tx);
    let status: 'open' | 'requested' = 'open';
    let knownCleaner = false;
    if (input.mode !== 'market') {
      if (!input.cleanerId) throw new DomainError('Elige un limpiador', 'invalid_input');
      const [c] = await tx.query<{ verification_status: string; invited_by: string | null }>(
        `select c.verification_status, c.invited_by from public.cleaner_profiles c join public.profiles p on p.id = c.user_id
          where c.user_id = $1 and not p.suspended`,
        [input.cleanerId],
      );
      if (!c || c.verification_status !== 'verified') throw new DomainError('Ese limpiador no está disponible', 'invalid_input');
      if (input.mode === 'byoc' && c.invited_by !== userId) throw new DomainError('Ese limpiador no fue invitado por ti', 'invalid_input');
      if (input.mode === 'direct' && c.invited_by && c.invited_by !== userId) throw new DomainError('Ese limpiador no está disponible', 'invalid_input');
      // a host's own cleaner always gets the own-cleaner terms: lower fee, no damage cover
      if (c.invited_by === userId) input.mode = 'byoc';
      status = 'requested';
      knownCleaner = c.invited_by === userId || (await isKnownCleaner(tx, userId, input.cleanerId, settings));
    }

    const [{ client_level: clientLevel }] = await tx.query<{ client_level: ClientLevel }>('select client_level from public.profiles where id = $1', [userId]);
    const equipmentBy = input.equipmentBy ?? p.equipment_by;
    // extras that do not apply to this kind of property are dropped (and not charged)
    input.extras = input.extras.filter((k) => extrasFor(p.usage).includes(k));
    const spec = { sqm: p.sqm, beds: p.beds, baths: p.baths };
    const price = quote({ property: spec, type: input.type, extras: input.extras, equipmentBy, mode: input.mode, recurrence: input.recurrence, startsAt, now, knownCleaner }, settings);

    const [b] = await tx.query<{ id: string; code: string }>(
      `insert into public.bookings (property_id, client_id, cleaner_id, mode, recurrence, cleaning_type, extras, equipment_by, comuna,
          starts_at, deadline_at, notes, status, payment_state, price, total, cleaner_pay, client_level)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'pending',$14,$15,$16,$17) returning id, code`,
      [p.id, userId, status === 'requested' ? input.cleanerId : null, input.mode, input.recurrence, input.type, input.extras, equipmentBy,
        p.comuna, startsAt.toISOString(), deadlineAt?.toISOString() ?? null, input.notes, status, JSON.stringify(price), price.total, price.cleanerPay, clientLevel],
    );
    const tasks = buildChecklist(spec, input.type, input.extras, p.usage);
    for (const [i, t] of tasks.entries())
      await tx.query('insert into public.booking_tasks (booking_id, position, zone, label) values ($1,$2,$3,$4)', [b.id, i, t.zone, t.label]);
    await tx.query('insert into public.booking_events (booking_id, actor_id, text) values ($1,$2,$3)', [b.id, userId, isPayLater(startsAt, now, settings) ? 'Limpieza programada; el pago se pide cerca de la fecha' : 'Reserva creada; esperando garantía de pago']);
    return { id: b.id, code: b.code, price, payLater: isPayLater(startsAt, now, settings) };
  });
}

// ───────────────────────── payment authorization (checkout) ─────────────────────────

export interface CardData {
  token: string;
  paymentMethodId: string;
  issuerId?: string;
}

/**
 * Client confirms payment. The PSP holds the funds (or charges, if the booking is
 * too far ahead for a hold). Only then the job becomes visible to cleaners.
 */
export type PaymentMethod = 'card' | 'transfer';

export async function authorizePayment(deps: Deps, userId: string, bookingId: string, card?: CardData, method: PaymentMethod = 'card') {
  const now = nowOf(deps);
  const psp = method === 'transfer' ? deps.providers?.transfer : deps.payments;
  if (!psp) throw new DomainError('Método de pago no disponible', 'invalid_input');
  const prep = await asService(deps.sql, async (tx) => {
    const settings = await loadSettings(tx);
    if (method === 'transfer' && !settings.transferPayments) throw new DomainError('Método de pago no disponible', 'invalid_input');
    const [b] = await tx.query<BookingRow>('select * from public.bookings where id = $1', [bookingId]);
    if (!b || b.client_id !== userId) throw new DomainError('Reserva no encontrada', 'forbidden');
    if (b.payment_state !== 'pending' || !['open', 'requested'].includes(b.status))
      throw new DomainError('Esta reserva ya tiene su pago garantizado', 'invalid_state');
    const [existing] = await tx.query<{ id: string; state: string; provider: string }>(`select id, state, provider from public.payments where booking_id = $1 and kind = 'booking' and state <> 'failed'`, [bookingId]);
    if (existing && existing.provider === 'transfer' && existing.state === 'pending') {
      // the host changes their mind: drop the transfer that has not been confirmed yet
      await tx.query(`update public.payments set state = 'failed', last_error = 'Reemplazado por otro método de pago', updated_at = now() where id = $1`, [existing.id]);
    } else if (existing) throw new DomainError('Ya hay un pago en proceso para esta reserva', 'conflict');
    // prepay by transfer lowers the client fee for enabled accounts; any other method pays the list fee
    const [{ prepay_enabled: prepayEnabled }] = await tx.query<{ prepay_enabled: boolean }>('select prepay_enabled from public.profiles where id = $1', [userId]);
    const repriced = withPrepay(b.price, method === 'transfer' && prepayEnabled, settings);
    if (repriced.total !== b.total) {
      await tx.query('update public.bookings set price = $2, total = $3 where id = $1', [bookingId, JSON.stringify(repriced), repriced.total]);
      b.price = repriced;
      b.total = repriced.total;
    }
    const [{ email }] = await tx.query<{ email: string }>('select email from public.user_directory where id = $1', [userId]);
    const key = `auth:${bookingId}:${randomUUID()}`;
    const [pay] = await tx.query<{ id: string }>(
      `insert into public.payments (booking_id, provider, amount, state, idempotency_key) values ($1, $2, $3, 'pending', $4) returning id`,
      [bookingId, psp.name, b.total, key],
    );
    const daysAhead = (new Date(b.starts_at).getTime() - now.getTime()) / 864e5;
    return { b, key, paymentRow: pay.id, email, holdOnly: daysAhead <= settings.authorizeDaysBefore };
  });

  let res;
  try {
    res = await psp.authorize({
      bookingId,
      bookingCode: prep.b.code,
      amount: prep.b.total,
      description: `Naki · limpieza ${prep.b.code}`,
      payerEmail: prep.email,
      holdOnly: prep.holdOnly,
      platformFee: prep.b.total - prep.b.cleaner_pay,
      idempotencyKey: prep.key,
      cardToken: card?.token,
      paymentMethodId: card?.paymentMethodId,
      issuerId: card?.issuerId,
    });
  } catch (e) {
    await asService(deps.sql, (tx) =>
      tx.query(`update public.payments set state = 'failed', last_error = $2, updated_at = now() where id = $1`, [prep.paymentRow, (e as Error).message.slice(0, 500)]),
    );
    throw e instanceof PaymentError ? new DomainError(e.message, 'invalid_input') : e;
  }

  return asService(deps.sql, async (tx) => {
    await tx.query(`update public.payments set provider_payment_id = $2, state = $3, raw = $4, updated_at = now() where id = $1`, [
      prep.paymentRow, res.providerPaymentId, res.state, JSON.stringify(res.raw ?? null),
    ]);
    if (res.state !== 'authorized' && res.state !== 'captured') {
      return { state: res.state }; // e.g. pending review at the PSP; the webhook will finish it
    }
    await markPaymentSecured(tx, prep.b, res.state, userId);
    return { state: res.state };
  });
}

/** A job that was a direct request is now open: tell the comuna's cleaners. */
async function notifyCleanersOfOpenJob(tx: Sql, b: BookingRow, text = `Nuevo trabajo disponible en ${b.comuna} (${b.code}).`) {
  const cleaners = await tx.query<{ user_id: string }>(
    `select c.user_id from public.cleaner_profiles c join public.profiles p on p.id = c.user_id
      where c.verification_status = 'verified' and not p.suspended and $1 = any(c.comunas)
        and (c.invited_by is null or c.invited_by = $2) and c.user_id is distinct from $3 limit 200`,
    [b.comuna, b.client_id, b.cleaner_id],
  );
  for (const c of cleaners)
    await tx.query('insert into public.notifications (user_id, booking_id, text) values ($1,$2,$3)', [c.user_id, b.id, text]);
}

/** Booking payment is held/charged: update booking and tell cleaners about the job. */
export async function markPaymentSecured(tx: Sql, b: BookingRow, state: 'authorized' | 'captured', actorId: string | null) {
  const notes: { user_id: string; text: string }[] = [];
  if (b.status === 'requested' && b.cleaner_id) {
    notes.push({ user_id: b.cleaner_id, text: `Tienes una solicitud directa de limpieza (${b.code}). Acéptala o recházala.` });
  } else if (b.status === 'open') {
    const cleaners = await tx.query<{ user_id: string }>(
      `select c.user_id from public.cleaner_profiles c join public.profiles p on p.id = c.user_id
        where c.verification_status = 'verified' and not p.suspended and $1 = any(c.comunas)
          and (c.invited_by is null or c.invited_by = $2) limit 200`,
      [b.comuna, b.client_id],
    );
    for (const c of cleaners) notes.push({ user_id: c.user_id, text: `Nuevo trabajo disponible en ${b.comuna} (${b.code}).` });
  }
  await tx.query(`select public.apply_booking_transition($1, $2, $3, $4, '[]', '[]', $5, $6)`, [
    b.id, b.version, actorId, JSON.stringify({ payment_state: state }),
    JSON.stringify([state === 'authorized' ? 'Pago retenido en garantía por el proveedor de pagos' : 'Pago cobrado y retenido hasta completar el servicio']),
    JSON.stringify(notes),
  ]);
}

// ───────────────────────── actions ─────────────────────────

/** Actions a user can request from the UI. Evidence and conflicts are computed server-side. */
export type UserAction =
  | { type: 'accept' }
  | { type: 'decline' }
  | { type: 'check_in' }
  | { type: 'submit' }
  | { type: 'approve'; rating?: number; comment?: string; tip?: number }
  | { type: 'open_dispute'; reason: 'incomplete' | 'quality' | 'damage' | 'missing_item' | 'no_show' | 'late' | 'other'; detail: string; refundPct: number }
  | { type: 'propose'; refundPct: number; message?: string }
  | { type: 'accept_proposal' }
  | { type: 'withdraw_dispute' }
  | { type: 'escalate' }
  | { type: 'resolve'; refundPct: number; note: string }
  | { type: 'reassign'; note: string }
  | { type: 'report_no_show' }
  | { type: 'cancel'; reason?: string };

export const UserActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('accept') }),
  z.object({ type: z.literal('decline') }),
  z.object({ type: z.literal('check_in') }),
  z.object({ type: z.literal('submit') }),
  z.object({ type: z.literal('approve'), rating: z.number().int().min(1).max(5).optional(), comment: z.string().max(1000).optional(), tip: z.number().int().min(0).max(100000).optional() }),
  z.object({ type: z.literal('open_dispute'), reason: z.enum(['incomplete', 'quality', 'damage', 'missing_item', 'no_show', 'late', 'other']), detail: z.string().min(10).max(2000), refundPct: z.number().int().min(1).max(100) }),
  z.object({ type: z.literal('propose'), refundPct: z.number().int().min(0).max(100), message: z.string().max(2000).optional() }),
  z.object({ type: z.literal('accept_proposal') }),
  z.object({ type: z.literal('withdraw_dispute') }),
  z.object({ type: z.literal('escalate') }),
  z.object({ type: z.literal('resolve'), refundPct: z.number().int().min(0).max(100), note: z.string().min(10).max(2000) }),
  z.object({ type: z.literal('reassign'), note: z.string().min(3).max(2000) }),
  z.object({ type: z.literal('report_no_show') }),
  z.object({ type: z.literal('cancel'), reason: z.string().max(500).optional() }),
]);

export async function performAction(deps: Deps, userId: string, bookingId: string, rawAction: UserAction) {
  const action = UserActionSchema.parse(rawAction) as UserAction;
  const now = nowOf(deps);
  const result = await asService(deps.sql, async (tx) => {
    const [row] = await tx.query<BookingRow>('select * from public.bookings where id = $1', [bookingId]);
    if (!row) throw new DomainError('Reserva no encontrada', 'forbidden');
    const actor = await getActor(tx, userId);
    const settings = await loadSettings(tx);
    const state = rowToState(row);

    let domainAction: BookingAction;
    switch (action.type) {
      case 'accept': {
        const [c] = await tx.query<{ n: number }>(
          `select count(*)::int n from public.bookings where cleaner_id = $1 and id <> $2
             and status in ('accepted', 'in_progress')
             and tstzrange(starts_at, coalesce(deadline_at, starts_at + make_interval(mins => ((price->>'durationHours')::numeric * 60)::int)))
              && tstzrange($3::timestamptz, $4::timestamptz)`,
          [userId, bookingId, row.starts_at, new Date(new Date(row.starts_at).getTime() + row.price.durationHours * 3_600_000).toISOString()],
        );
        if (actor.role === 'cleaner') {
          const [cp] = await tx.query<{ conduct_version: string | null }>('select conduct_version from public.cleaner_profiles where user_id = $1', [userId]);
          if (!conductAccepted(cp?.conduct_version))
            throw new DomainError('Antes de tomar trabajos debes leer y aceptar el código de conducta (en Mi perfil).', 'forbidden');
        }
        // leaving a job late adds a bonus to it: the same person can't come back for that bonus
        const left = await tx.query('select 1 from public.cleaner_incidents where booking_id = $1 and cleaner_id = $2 and not excused limit 1', [bookingId, userId]);
        if (left.length) throw new DomainError('Ya dejaste este trabajo, así que ahora lo puede tomar otra persona', 'forbidden');
        const loyalty = actor.role === 'cleaner' ? commissionFor(await trackRecord(tx, userId, row.client_id), settings) : null;
        const knownCleaner = actor.role === 'cleaner' && (actor.invitedBy === row.client_id || (await isKnownCleaner(tx, row.client_id, userId, settings)));
        domainAction = { type: 'accept', hasScheduleConflict: c.n > 0, commissionPct: loyalty?.pct, commissionReason: loyalty?.reason, knownCleaner };
        break;
      }
      case 'submit': {
        const [t] = await tx.query<{ total: number; done: number }>(
          'select count(*)::int total, count(*) filter (where done)::int done from public.booking_tasks where booking_id = $1', [bookingId]);
        const [ph] = await tx.query<{ n: number }>(`select count(*)::int n from public.booking_photos where booking_id = $1 and kind = 'after'`, [bookingId]);
        domainAction = { type: 'submit', evidence: { tasksDone: t.done, tasksTotal: t.total, afterPhotos: ph.n } };
        break;
      }
      case 'check_in': {
        const [ph] = await tx.query<{ n: number }>(`select count(*)::int n from public.booking_photos where booking_id = $1 and kind = 'before'`, [bookingId]);
        if (row.cleaner_id === userId && ph.n < settings.minBeforePhotos)
          throw new DomainError(`Sube al menos ${settings.minBeforePhotos} foto del antes para hacer check-in: muestra cómo encontraste la propiedad y te protege si hay un reclamo.`, 'invalid_input');
        domainAction = { type: 'check_in' };
        break;
      }
      case 'report_no_show':
      case 'cancel': {
        // photos taken around the start prove that the cleaner was there even if they forgot to check in
        const [ph] = await tx.query<{ n: number }>(
          `select count(*)::int n from public.booking_photos where booking_id = $1 and uploaded_by = $2 and created_at >= $3::timestamptz - make_interval(mins => $4)`,
          [bookingId, row.cleaner_id, row.starts_at, settings.checkInEarlyMinutes]);
        domainAction = { ...action, arrived: ph.n > 0 };
        break;
      }
      case 'approve':
        domainAction = { type: 'approve', rating: action.rating, tip: action.tip };
        break;
      default:
        domainAction = action as BookingAction;
    }

    const r = transition(state, domainAction, actor, now, settings);
    await persist(tx, row, r, actor, { checkedIn: action.type === 'check_in' ? now : undefined, now, settings });

    if (action.type === 'approve' && action.rating && row.cleaner_id)
      await tx.query('insert into public.reviews (booking_id, client_id, cleaner_id, rating, comment) values ($1,$2,$3,$4,$5)', [
        bookingId, userId, row.cleaner_id, action.rating, action.comment ?? '',
      ]);
    await disputeThread(tx, row, action, actor);
    // the job is open again: tell the other cleaners in the comuna
    if (action.type === 'reassign' || action.type === 'report_no_show')
      await notifyCleanersOfOpenJob(tx, row, `Turno urgente en ${row.comuna} (${row.code}) con bono de ${r.next.bonus.toLocaleString('es-CL')} CLP.`);
    if (['resolve', 'reassign'].includes(action.type) || (action.type === 'cancel' && (actor.role === 'support' || actor.role === 'admin'))) await audit(tx, userId, `Soporte: ${action.type}`, `${row.code} ${JSON.stringify(action)}`);
    return r;
  }).catch((e) => {
    if (isVersionConflict(e)) throw new VersionConflictError();
    throw e;
  });

  if (result.effects.payments.length || result.effects.ledger.length) await processPaymentOps(deps).catch(() => undefined);
  return result.next;
}

/**
 * Recompute a client's usage level after a completed turn (or from the cron).
 * Moving up sends a thank-you notification; moving down is silent.
 */
export async function refreshClientLevel(tx: Sql, clientId: string, s: PlatformSettings, now: Date): Promise<ClientLevel> {
  const [u] = await tx.query<{ client_level: ClientLevel; prepay_enabled: boolean; recent: number; keep: number }>(
    `select p.client_level, p.prepay_enabled,
            (select count(*)::int from public.bookings b where b.client_id = p.id and b.status = 'completed' and b.starts_at > $2::timestamptz - make_interval(days => $3)) recent,
            (select count(*)::int from public.bookings b where b.client_id = p.id and b.status = 'completed' and b.starts_at > $2::timestamptz - make_interval(days => $4)) keep
       from public.profiles p where p.id = $1`,
    [clientId, now.toISOString(), s.clientLevelWindowDays, s.clientLevelKeepDays],
  );
  if (!u) return 'basic';
  const level = nextClientLevel(u.client_level, { recentTurns: u.recent, keepTurns: u.keep, prepayEnabled: u.prepay_enabled }, s);
  if (level === u.client_level) return level;
  await tx.query('update public.profiles set client_level = $2, client_level_since = $3 where id = $1', [clientId, level, now.toISOString()]);
  const rank = { basic: 0, plus: 1, pro: 2 };
  const msg = rank[level] > rank[u.client_level] ? levelUpMessage(level) : null;
  if (msg) await tx.query('insert into public.notifications (user_id, text) values ($1, $2)', [clientId, msg]);
  return level;
}

/** The cleaner a Plus/Pro client has worked with most in the last 60 days, if still available: their "limpiadora fija". */
export async function regularCleaner(tx: Sql, clientId: string): Promise<string | null> {
  const [r] = await tx.query<{ cleaner_id: string }>(
    `select b.cleaner_id from public.bookings b
       join public.cleaner_profiles c on c.user_id = b.cleaner_id join public.profiles k on k.id = b.cleaner_id
      where b.client_id = $1 and b.status = 'completed' and b.starts_at > now() - interval '60 days'
        and c.verification_status = 'verified' and not k.suspended and (c.invited_by is null or c.invited_by = $1)
      group by b.cleaner_id order by count(*) desc, max(b.starts_at) desc limit 1`,
    [clientId],
  );
  return r?.cleaner_id ?? null;
}

/**
 * Is this host past the first cleanings with this cleaner? Confirmed ones count too, so a
 * host who books weeks ahead does not pay the first-cleanings fee more than `newPairJobs` times.
 */
export async function isKnownCleaner(tx: Sql, clientId: string, cleanerId: string, s: PlatformSettings): Promise<boolean> {
  const [r] = await tx.query<{ n: number }>(
    `select count(*)::int n from public.bookings where client_id = $1 and cleaner_id = $2
        and status in ('accepted', 'in_progress', 'submitted', 'disputed', 'completed')`,
    [clientId, cleanerId],
  );
  return r.n >= s.newPairJobs;
}

/** What a cleaner has earned on the platform: drives their loyalty commission. */
export async function trackRecord(tx: Sql, cleanerId: string, clientId: string) {
  const [r] = await tx.query<{ jobs_completed: number; reliability_pct: number | null; rating_avg: string; rating_count: number; with_client: number }>(
    `select c.jobs_completed, c.reliability_pct, c.rating_avg, c.rating_count,
            (select count(*)::int from public.bookings b where b.cleaner_id = c.user_id and b.client_id = $2 and b.status = 'completed') with_client
       from public.cleaner_profiles c where c.user_id = $1`,
    [cleanerId, clientId],
  );
  return {
    jobsCompleted: r?.jobs_completed ?? 0,
    reliabilityPct: r?.reliability_pct ?? null,
    ratingAvg: Number(r?.rating_avg ?? 0),
    ratingCount: r?.rating_count ?? 0,
    jobsWithClient: r?.with_client ?? 0,
  };
}

async function persist(tx: Sql, row: BookingRow, r: TransitionResult, actor: Actor, extra: { checkedIn?: Date; now: Date; settings: PlatformSettings }) {
  const { next, effects } = r;
  const patch: Record<string, unknown> = {
    status: next.status,
    payment_state: next.payment,
    cleaner_id: next.cleanerId,
    mode: next.mode,
    bonus: next.bonus,
    tip: next.tip,
    submitted_at: next.submittedAt,
    review_deadline: next.reviewDeadline,
    dispute: next.dispute,
  };
  if (extra.checkedIn) patch.checked_in_at = extra.checkedIn.toISOString();

  // payouts to the cleaner who did (or reserved) the work
  const payee = row.cleaner_id;
  const ops: { kind: string; amount?: number; recipient_id?: string }[] = effects.payments.map((p) => ({ ...p }));
  if (payee)
    for (const l of effects.ledger)
      if (l.type === 'cleaner_payout' || l.type === 'tip') ops.push({ kind: 'payout', amount: l.amount, recipient_id: payee });

  const staff = effects.notify.some((n) => n.to === 'staff') ? await staffIds(tx) : [];
  const notes: { user_id: string; text: string }[] = [];
  for (const n of effects.notify) {
    const targets =
      n.to === 'client' ? [row.client_id] : n.to === 'cleaner' ? [next.cleanerId ?? row.cleaner_id] : n.to === 'staff' ? staff : [n.to];
    // priority support: staff see Pro clients' cases flagged
    // people know bookings by their code, not by the internal id
    const plain = n.text.replaceAll(row.id, row.code);
    const text = n.to === 'staff' && row.client_level === 'pro' && !plain.startsWith('[Cliente Pro]') ? `[Cliente Pro] ${plain}` : plain;
    for (const t of targets) if (t && t !== actor.id) notes.push({ user_id: t, text });
  }
  // same-day payout promise, stated in the cleaner's release notification
  if (payee && ops.some((o) => o.kind === 'payout')) {
    const promise = `Te lo transferimos ${payoutPromise(payoutDueAt(extra.now, extra.settings.payoutCutoffHour), extra.now)}.`;
    const note = notes.find((n) => n.user_id === payee);
    if (note) note.text = `${note.text} ${promise}`;
    else notes.push({ user_id: payee, text: `Tienes un pago liberado. ${promise}` });
  }

  await tx.query(`select public.apply_booking_transition($1, $2, $3, $4, $5, $6, $7, $8, $9)`, [
    row.id, row.version, actor.id === 'system' ? null : actor.id, JSON.stringify(patch), JSON.stringify(effects.ledger),
    JSON.stringify(ops), JSON.stringify(effects.events), JSON.stringify(notes),
    effects.incident ? JSON.stringify({ cleaner_id: effects.incident.cleanerId, kind: effects.incident.kind }) : null,
  ]);
  if (next.status === 'completed' && row.status !== 'completed') {
    const level = await refreshClientLevel(tx, row.client_id, extra.settings, extra.now);
    if (level === 'pro') {
      const [{ n }] = await tx.query<{ n: number }>(`select count(*)::int n from public.booking_photos where booking_id = $1 and kind = 'after'`, [row.id]);
      await tx.query('insert into public.notifications (user_id, booking_id, text) values ($1,$2,$3)', [
        row.client_id, row.id, `Reporte del turno ${row.code}: checklist completo y ${n} foto${n === 1 ? '' : 's'} del resultado. Ábrelo para verlas.`]);
    }
  }
  // the cleaner's commission changes on accept / when they leave the job; the host's fee can go down on accept
  if (JSON.stringify(next.price) !== JSON.stringify(row.price))
    await tx.query('update public.bookings set price = $2, cleaner_pay = $3, total = $4 where id = $1', [row.id, JSON.stringify(next.price), next.price.cleanerPay, next.price.total]);
}

async function disputeThread(tx: Sql, row: BookingRow, a: UserAction, actor: Actor) {
  const role = actor.role === 'client' ? 'client' : actor.role === 'cleaner' ? 'cleaner' : 'support';
  const add = (kind: string, pct: number | null, body: string) =>
    tx.query('insert into public.dispute_messages (booking_id, author_id, author_role, kind, refund_pct, body) values ($1,$2,$3,$4,$5,$6)', [row.id, actor.id, role, kind, pct, body]);
  if (a.type === 'open_dispute') await add('proposal', a.refundPct, a.detail);
  if (a.type === 'propose') await add('proposal', a.refundPct, a.message ?? '');
  if (a.type === 'escalate') await add('escalate', null, 'Se solicitó revisión de Soporte');
  if (a.type === 'resolve') await add('resolution', a.refundPct, a.note);
  if (a.type === 'accept_proposal') await add('resolution', row.dispute?.proposal?.refundPct ?? null, 'Propuesta aceptada');
}

// ───────────────────────── checklist, photos, chat ─────────────────────────

export async function setTaskDone(deps: Deps, userId: string, bookingId: string, taskId: string, done: boolean) {
  return asService(deps.sql, async (tx) => {
    const [b] = await tx.query<BookingRow>('select * from public.bookings where id = $1', [bookingId]);
    if (!b || b.cleaner_id !== userId) throw new DomainError('No tienes permiso sobre esta reserva', 'forbidden');
    if (b.status !== 'in_progress') throw new DomainError('Haz check-in antes de marcar tareas', 'invalid_state');
    const r = await tx.query('update public.booking_tasks set done = $3, done_at = case when $3 then now() end where id = $1 and booking_id = $2 returning id', [taskId, bookingId, done]);
    if (!r.length) throw new DomainError('Tarea no encontrada', 'invalid_input');
  });
}

export async function addPhoto(deps: Deps, userId: string, bookingId: string, kind: 'before' | 'after' | 'issue', storagePath: string) {
  if (!storagePath.startsWith(`${bookingId}/`) || storagePath.includes('..')) throw new DomainError('Ruta de archivo inválida', 'invalid_input');
  return asService(deps.sql, async (tx) => {
    const [b] = await tx.query<BookingRow>('select * from public.bookings where id = $1', [bookingId]);
    if (!b) throw new DomainError('Reserva no encontrada', 'forbidden');
    const cleanerOk = b.cleaner_id === userId && kind !== 'issue' && ['accepted', 'in_progress'].includes(b.status);
    const clientOk = b.client_id === userId && kind === 'issue' && ['submitted', 'disputed'].includes(b.status);
    if (!cleanerOk && !clientOk) throw new DomainError('No puedes subir fotos en este momento', 'forbidden');
    const [{ n }] = await tx.query<{ n: number }>('select count(*)::int n from public.booking_photos where booking_id = $1', [bookingId]);
    if (n >= 40) throw new DomainError('Máximo 40 fotos por reserva', 'invalid_input');
    await tx.query('insert into public.booking_photos (booking_id, kind, storage_path, uploaded_by) values ($1,$2,$3,$4)', [bookingId, kind, storagePath, userId]);
  });
}

export async function postMessage(deps: Deps, userId: string, bookingId: string, body: string) {
  let text = body.trim();
  if (!text || text.length > 2000) throw new DomainError('Mensaje inválido', 'invalid_input');
  const { mask } = await asService(deps.sql, async (tx) => {
    const actor = await getActor(tx, userId);
    const settings = await loadSettings(tx);
    return { mask: settings.maskContactsInChat && (actor.role === 'client' || actor.role === 'cleaner') };
  });
  let masked = false;
  if (mask) ({ text, masked } = maskContacts(text));
  // RLS decides who may write here
  await asUser(deps.sql, userId, (tx) =>
    tx.query('insert into public.booking_messages (booking_id, author_id, body) values ($1,$2,$3)', [bookingId, userId, text]),
  ).catch(() => {
    throw new DomainError('No puedes escribir en esta reserva', 'forbidden');
  });
  return { masked };
}

export async function postDisputeMessage(deps: Deps, userId: string, bookingId: string, body: string) {
  const text = body.trim();
  if (text.length < 2 || text.length > 2000) throw new DomainError('Mensaje inválido', 'invalid_input');
  return asService(deps.sql, async (tx) => {
    const [b] = await tx.query<BookingRow>('select * from public.bookings where id = $1', [bookingId]);
    const actor = await getActor(tx, userId);
    const staff = actor.role === 'support' || actor.role === 'admin';
    if (!b || b.status !== 'disputed' || !(staff || b.client_id === userId || b.cleaner_id === userId)) throw new DomainError('No puedes escribir en este caso', 'forbidden');
    const role = staff ? 'support' : b.client_id === userId ? 'client' : 'cleaner';
    await tx.query(`insert into public.dispute_messages (booking_id, author_id, author_role, kind, body) values ($1,$2,$3,'message',$4)`, [bookingId, userId, role, text]);
  });
}

// ───────────────────────── background work ─────────────────────────

/** Run by the cron endpoint every few minutes. */
export async function systemTick(deps: Deps) {
  const now = nowOf(deps);
  const out = { released: 0, escalated: 0, expired: 0, conflicts: 0, replacements: 0 };
  const candidates = await asService(deps.sql, (tx) =>
    tx.query<BookingRow>(
      `select * from public.bookings
        where (status = 'submitted' and review_deadline <= $1)
           or (status = 'disputed' and coalesce((dispute->>'escalated')::boolean, false) = false)
           or (status in ('open', 'requested') and payment_state in ('authorized', 'captured') and starts_at <= $1::timestamptz + interval '2 days')
        limit 200`,
      [now.toISOString()],
    ),
  );
  for (const row of candidates) {
    try {
      await asService(deps.sql, async (tx) => {
        const settings = await loadSettings(tx);
        const action = dueSystemAction(rowToState(row), now, settings);
        if (!action) return;
        const r = transition(rowToState(row), action, SYSTEM, now, settings);
        await persist(tx, row, r, SYSTEM, { now, settings });
        if (action.type === 'auto_release') out.released++;
        else if (action.type === 'escalate') out.escalated++;
        else if (action.type === 'expire_unfilled') out.expired++;
        else out.replacements++;
        if (action.type === 'release_request') await notifyCleanersOfOpenJob(tx, row);
        if (action.type === 'boost_replacement')
          await notifyCleanersOfOpenJob(tx, row, `Turno urgente en ${row.comuna} (${row.code}) con bono de ${r.next.bonus.toLocaleString('es-CL')} CLP.`);
      });
    } catch (e) {
      if (isVersionConflict(e)) out.conflicts++;
      else throw e;
    }
  }

  await requestScheduledPayments(deps, now);
  await chargeExpiringHolds(deps, now);

  // unpaid bookings expire after 2 hours (cleanings scheduled ahead: see requestScheduledPayments)
  const expired = await asService(deps.sql, async (tx) =>
    tx.query(
      `update public.bookings set status = 'cancelled', version = version + 1, updated_at = now()
        where status in ('open', 'requested') and payment_state = 'pending' and created_at < $1::timestamptz - interval '2 hours'
          and not (${SCHEDULED_AHEAD})
          and not exists (select 1 from public.payments p where p.booking_id = bookings.id and p.state = 'pending')
        returning id`,
      [now.toISOString(), (await loadSettings(tx)).authorizeDaysBefore],
    ),
  );
  out.expired += expired.length;

  // transfers that never arrived: after 24 h, or 3 h before the job, release the slot
  // (unless there is still time to pay a cleaning scheduled ahead)
  const stale = await asService(deps.sql, async (tx) => {
    const rows = await tx.query<{ booking_id: string; client_id: string; code: string; starts_at: string }>(
      `update public.payments p set state = 'failed', last_error = 'Transferencia no recibida a tiempo', updated_at = now()
         from public.bookings b
        where b.id = p.booking_id and p.provider = 'transfer' and p.state = 'pending' and b.payment_state = 'pending'
          and (p.created_at < $1::timestamptz - interval '24 hours' or b.starts_at < $1::timestamptz + interval '3 hours')
        returning p.booking_id, b.client_id, b.code, b.starts_at`,
      [now.toISOString()],
    );
    const s = await loadSettings(tx);
    for (const r of rows) {
      if (isPayLater(r.starts_at, now, s)) {
        await tx.query('insert into public.notifications (user_id, booking_id, text) values ($1,$2,$3)', [r.client_id, r.booking_id, `No recibimos la transferencia de la limpieza ${r.code}. Sigue programada y te pediremos el pago cerca de la fecha. Si ya transferiste, escríbenos.`]);
        continue;
      }
      await tx.query(`update public.bookings set status = 'cancelled', version = version + 1, updated_at = now() where id = $1 and status in ('open', 'requested')`, [r.booking_id]);
      await tx.query('insert into public.booking_events (booking_id, text) values ($1, $2)', [r.booking_id, 'Reserva cancelada: no se recibió la transferencia a tiempo']);
      await tx.query('insert into public.notifications (user_id, booking_id, text) values ($1,$2,$3)', [r.client_id, r.booking_id, `Cancelamos la reserva ${r.code} porque no recibimos la transferencia a tiempo. Si ya transferiste, escríbenos y te devolvemos el dinero.`]);
    }
    return rows;
  });
  out.expired += stale.length;

  // client levels: quiet downgrades for clients who stopped booking
  const leveled = await asService(deps.sql, (tx) => tx.query<{ id: string }>(`select id from public.profiles where role = 'client' and client_level <> 'basic' limit 500`));
  for (const c of leveled) await asService(deps.sql, async (tx) => refreshClientLevel(tx, c.id, await loadSettings(tx), now));

  // metrics (cookie-consented) are kept 13 months
  await asService(deps.sql, (tx) => tx.query(`delete from public.analytics_events where created_at < $1::timestamptz - interval '13 months'`, [now.toISOString()]));

  await processPaymentOps(deps);
  return out;
}

/** The booking was made before its payment could be held ($2: authorizeDaysBefore). */
const SCHEDULED_AHEAD = `starts_at - created_at > make_interval(days => $2::int)`;
const PAY_REQUESTED = 'Pago solicitado al cliente';
const PAY_REMINDED = 'Recordatorio de pago enviado al cliente';

/**
 * Cleanings scheduled ahead are not paid when booked, because a card hold only lasts 7 days.
 * Ask for the payment when it can be held, remind once, and release the date if it never comes.
 */
async function requestScheduledPayments(deps: Deps, now: Date) {
  await asService(deps.sql, async (tx) => {
    const s = await loadSettings(tx);
    const due = await tx.query<BookingRow & { asked: boolean; reminded: boolean }>(
      `select b.*, exists (select 1 from public.booking_events e where e.booking_id = b.id and e.text = $3) asked,
              exists (select 1 from public.booking_events e where e.booking_id = b.id and e.text = $4) reminded
         from public.bookings b
        where b.status in ('open', 'requested') and b.payment_state = 'pending' and ${SCHEDULED_AHEAD}
          and b.starts_at <= $1::timestamptz + make_interval(days => $2::int)
          and not exists (select 1 from public.payments p where p.booking_id = b.id and p.state = 'pending')
        order by b.starts_at limit 200 for update of b skip locked`,
      [now.toISOString(), s.authorizeDaysBefore, PAY_REQUESTED, PAY_REMINDED],
    );
    for (const b of due) {
      const hoursLeft = (new Date(b.starts_at).getTime() - now.getTime()) / 3_600_000;
      const tell = async (event: string, text: string) => {
        await tx.query('insert into public.booking_events (booking_id, text) values ($1, $2)', [b.id, event]);
        await tx.query('insert into public.notifications (user_id, booking_id, text) values ($1,$2,$3)', [b.client_id, b.id, text]);
      };
      const by = formatChile(payLaterDates(b.starts_at, s).payBy, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
      if (hoursLeft <= s.payDeadlineHours) {
        await tx.query(`update public.bookings set status = 'cancelled', version = version + 1, updated_at = now() where id = $1`, [b.id]);
        await tell('Limpieza liberada: no se pagó a tiempo', `Liberamos la limpieza ${b.code} porque no se pagó a tiempo. No se cobró nada. Si aún la necesitas, prográmala de nuevo.`);
      } else if (hoursLeft <= s.payReminderHours) {
        if (!b.reminded) await tell(PAY_REMINDED, `Último aviso: paga la limpieza ${b.code} antes del ${by} o liberaremos la fecha.`);
      } else if (!b.asked) await tell(PAY_REQUESTED, `Ya puedes pagar la limpieza ${b.code}. Págala antes del ${by} para que la vean los limpiadores.`);
    }
  });
}

/**
 * A card hold disappears after 7 days, and with it the cleaner's pay. If the booking is still not
 * settled by then (a long claim), charge it: from there any refund is made from that charge.
 */
async function chargeExpiringHolds(deps: Deps, now: Date) {
  const s = await asService(deps.sql, (tx) => loadSettings(tx));
  const holds = await asService(deps.sql, (tx) =>
    tx.query<{ id: string }>(
      `select b.id from public.bookings b join public.payments p on p.booking_id = b.id and p.kind = 'booking' and p.state = 'authorized'
        where b.payment_state = 'authorized' and b.status in ('open', 'requested', 'accepted', 'in_progress', 'submitted', 'disputed')
          and p.created_at <= $1::timestamptz - make_interval(days => $2::int) order by p.created_at limit 20`,
      [now.toISOString(), s.holdMaxDays],
    ),
  );
  for (const { id } of holds) {
    // the row stays locked during the charge, so nobody can settle the booking at the same time
    await asService(deps.sql, async (tx) => {
      const [b] = await tx.query<BookingRow>(`select * from public.bookings where id = $1 and payment_state = 'authorized' for update skip locked`, [id]);
      const [pay] = b ? await tx.query<{ id: string; provider: string; provider_payment_id: string; amount: number; last_error: string | null }>(`select * from public.payments where booking_id = $1 and kind = 'booking' and state = 'authorized'`, [id]) : [];
      if (!b || !pay) return;
      const psp = deps.providers?.[pay.provider] ?? deps.payments;
      try {
        const r = await psp.capture(pay.provider_payment_id, pay.amount, `hold:${pay.id}`);
        if (r.state !== 'captured') throw new PaymentError(`Estado inesperado: ${r.state}`, true);
      } catch (e) {
        await tx.query('update public.payments set last_error = $2, updated_at = now() where id = $1', [pay.id, (e as Error).message.slice(0, 500)]);
        if (!pay.last_error)
          for (const u of await staffIds(tx))
            await tx.query('insert into public.notifications (user_id, booking_id, text) values ($1,$2,$3)', [u, id, `URGENTE: no pudimos cobrar la retención de la reserva ${b.code}, que está por vencer. Revisa el panel de pagos.`]);
        return;
      }
      await tx.query(`update public.payments set state = 'captured', last_error = null, updated_at = now() where id = $1`, [pay.id]);
      await tx.query(`select public.apply_booking_transition($1, $2, null, $3, '[]', '[]', $4, '[]')`, [
        id, b.version, JSON.stringify({ payment_state: 'captured' }), JSON.stringify(['Pago cobrado antes de que venciera la retención; sigue en garantía hasta cerrar el caso'])]);
    });
  }
}

/** Execute pending PSP instructions from the outbox. Safe to run concurrently. */
export async function processPaymentOps(deps: Deps) {
  const ops = await asService(deps.sql, (tx) =>
    tx.query<{ id: string; booking_id: string; op: string; amount: number | null; attempts: number; idempotency_key: string; recipient_id: string | null }>(
      'select * from public.claim_payment_ops($1, $2)', [20, deps.payments.automaticPayouts],
    ),
  );
  let ok = 0, failed = 0;
  for (const op of ops) {
    try {
      const [pay] = await asService(deps.sql, (tx) =>
        tx.query<{ id: string; provider_payment_id: string | null; provider: string }>(`select id, provider_payment_id, provider from public.payments where booking_id = $1 and kind = 'booking' and state <> 'failed'`, [op.booking_id]),
      );
      let ref: string | null = null;
      let newState: string | null = null;
      const pid = pay?.provider_payment_id;
      const psp = (pay && deps.providers?.[pay.provider]) || deps.payments;
      if (psp.manual && op.op === 'refund') {
        // bank transfer refunds are done by a person: park them in the admin panel
        await asService(deps.sql, async (tx) => {
          await tx.query(`update public.payment_ops set status = 'manual', last_error = null, updated_at = now() where id = $1`, [op.id]);
          for (const s of await staffIds(tx))
            await tx.query('insert into public.notifications (user_id, booking_id, text) values ($1,$2,$3)', [s, op.booking_id, `Reembolso por transferencia pendiente: $${op.amount?.toLocaleString('es-CL')}.`]);
        });
        ok++;
        continue;
      }
      const needPid = () => {
        if (!pid) throw new PaymentError('La reserva no tiene un pago asociado', false);
        return pid;
      };
      switch (op.op) {
        case 'capture':
          newState = (await psp.capture(needPid(), op.amount!, op.idempotency_key)).state;
          break;
        case 'void':
          newState = (await psp.void(needPid(), op.idempotency_key)).state;
          break;
        case 'refund':
          newState = (await psp.refund(needPid(), op.amount!, op.idempotency_key)).state;
          break;
        case 'charge_tip': {
          const link = await deps.payments.createTipLink({ bookingId: op.booking_id, amount: op.amount!, description: 'Propina para tu limpiador(a) · Naki', idempotencyKey: op.idempotency_key });
          ref = link.ref;
          await asService(deps.sql, async (tx) => {
            const [b] = await tx.query<BookingRow>('select client_id from public.bookings where id = $1', [op.booking_id]);
            await tx.query('insert into public.notifications (user_id, booking_id, text) values ($1,$2,$3)', [b.client_id, op.booking_id, `Completa tu propina aquí: ${link.url}`]);
          });
          break;
        }
        case 'payout':
          // automatic-payout providers pay the cleaner as part of the capture
          break;
        default:
          throw new PaymentError(`Operación desconocida ${op.op}`, false);
      }
      await asService(deps.sql, async (tx) => {
        await tx.query(`update public.payment_ops set status = 'succeeded', provider_ref = $2, last_error = null, updated_at = now() where id = $1`, [op.id, ref]);
        if (newState && pay) await tx.query('update public.payments set state = $2, updated_at = now() where id = $1', [pay.id, newState]);
      });
      ok++;
    } catch (e) {
      const retryable = e instanceof PaymentError ? e.retryable : true;
      const final = !retryable || op.attempts >= 8;
      failed++;
      await asService(deps.sql, async (tx) => {
        await tx.query(`update public.payment_ops set status = $2, last_error = $3, updated_at = now() where id = $1`, [op.id, final ? 'failed' : 'pending', (e as Error).message.slice(0, 500)]);
        if (final) {
          for (const s of await staffIds(tx))
            await tx.query('insert into public.notifications (user_id, booking_id, text) values ($1,$2,$3)', [s, op.booking_id, `Falló una operación de pago (${op.op}). Revisa el panel de pagos.`]);
          await audit(tx, null, 'Pago fallido', `${op.op} ${op.booking_id}: ${(e as Error).message}`);
        }
      });
    }
  }
  return { ok, failed };
}

/** Staff marks a batch of cleaner payouts as transferred (manual bank transfer). */
export async function markPayoutsPaid(deps: Deps, staffId: string, opIds: string[], transferRef: string) {
  return asService(deps.sql, async (tx) => {
    const actor = await getActor(tx, staffId);
    if (actor.role !== 'admin') throw new DomainError('Solo administradores pueden registrar transferencias', 'forbidden');
    if (!transferRef.trim()) throw new DomainError('Indica el número de la transferencia', 'invalid_input');
    const rows = await tx.query<{ recipient_id: string; amount: number; booking_id: string }>(
      `update public.payment_ops set status = 'succeeded', provider_ref = $2, updated_at = now()
        where id = any($1::uuid[]) and op = 'payout' and status = 'pending' returning recipient_id, amount, booking_id`,
      [opIds, transferRef.trim()],
    );
    for (const r of rows)
      await tx.query('insert into public.notifications (user_id, booking_id, text) values ($1,$2,$3)', [r.recipient_id, r.booking_id, `Te transferimos $${r.amount.toLocaleString('es-CL')} (ref. ${transferRef.trim()}).`]);
    await audit(tx, staffId, 'Pagos a limpiadores', `${rows.length} transferencias · ref ${transferRef}`);
    return rows.length;
  });
}

/** Staff confirms that a host's bank transfer arrived: the booking becomes visible to cleaners. */
export async function confirmTransfer(deps: Deps, staffId: string, paymentId: string) {
  return asService(deps.sql, async (tx) => {
    const actor = await getActor(tx, staffId);
    if (actor.role !== 'admin') throw new DomainError('Solo administradores pueden confirmar transferencias', 'forbidden');
    const [pay] = await tx.query<{ booking_id: string; amount: number }>(
      `update public.payments set state = 'captured', updated_at = now() where id = $1 and provider = 'transfer' and state = 'pending' returning booking_id, amount`,
      [paymentId],
    );
    if (!pay) throw new DomainError('Esa transferencia ya no está pendiente', 'invalid_state');
    const [b] = await tx.query<BookingRow>('select * from public.bookings where id = $1', [pay.booking_id]);
    if (!b || b.payment_state !== 'pending' || !['open', 'requested'].includes(b.status))
      throw new DomainError('La reserva ya no espera este pago (¿fue cancelada?). Si recibiste el dinero, devuélvelo.', 'invalid_state');
    await markPaymentSecured(tx, b, 'captured', staffId);
    await tx.query('insert into public.notifications (user_id, booking_id, text) values ($1,$2,$3)', [b.client_id, b.id, `Recibimos tu transferencia de $${pay.amount.toLocaleString('es-CL')}. Tu reserva ${b.code} ya está publicada.`]);
    await audit(tx, staffId, 'Transferencia confirmada', `${b.code} · $${pay.amount}`);
  });
}

/** Staff records that a refund by bank transfer was made to the host. */
export async function markRefundsDone(deps: Deps, staffId: string, opIds: string[], transferRef: string) {
  return asService(deps.sql, async (tx) => {
    const actor = await getActor(tx, staffId);
    if (actor.role !== 'admin') throw new DomainError('Solo administradores pueden registrar reembolsos', 'forbidden');
    if (!transferRef.trim()) throw new DomainError('Indica el número de la transferencia', 'invalid_input');
    const rows = await tx.query<{ amount: number; booking_id: string }>(
      `update public.payment_ops set status = 'succeeded', provider_ref = $2, updated_at = now()
        where id = any($1::uuid[]) and op = 'refund' and status = 'manual' returning amount, booking_id`,
      [opIds, transferRef.trim()],
    );
    for (const r of rows) {
      const [b] = await tx.query<{ client_id: string; code: string }>('select client_id, code from public.bookings where id = $1', [r.booking_id]);
      await tx.query('insert into public.notifications (user_id, booking_id, text) values ($1,$2,$3)', [b.client_id, r.booking_id, `Te devolvimos $${r.amount.toLocaleString('es-CL')} por transferencia (reserva ${b.code}, ref. ${transferRef.trim()}).`]);
      await tx.query(`update public.payments set state = 'partially_refunded', updated_at = now() where booking_id = $1 and kind = 'booking' and state = 'captured'`, [r.booking_id]);
    }
    await audit(tx, staffId, 'Reembolsos por transferencia', `${rows.length} · ref ${transferRef}`);
    return rows.length;
  });
}

/** Support marks a cleaner's incident as justified (force majeure): it stops counting against their reliability. */
export async function excuseIncident(deps: Deps, staffId: string, incidentId: number, note: string) {
  return asService(deps.sql, async (tx) => {
    const actor = await getActor(tx, staffId);
    if (actor.role !== 'support' && actor.role !== 'admin') throw new DomainError('Solo Soporte puede justificar incidencias', 'forbidden');
    const text = note.trim();
    if (text.length < 3) throw new DomainError('Indica el motivo (por ejemplo: certificado médico)', 'invalid_input');
    const [row] = await tx.query<{ cleaner_id: string }>(
      'update public.cleaner_incidents set excused = true, note = $2 where id = $1 and not excused returning cleaner_id',
      [incidentId, text.slice(0, 500)],
    );
    if (!row) throw new DomainError('Incidencia no encontrada o ya justificada', 'invalid_state');
    await tx.query('insert into public.notifications (user_id, text) values ($1, $2)', [row.cleaner_id, `Soporte justificó tu cancelación (${text.slice(0, 120)}). No afecta tu índice de cumplimiento.`]);
    await audit(tx, staffId, 'Incidencia justificada', `${incidentId}: ${text}`);
  });
}
