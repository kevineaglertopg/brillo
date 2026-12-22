/**
 * Trust & safety: the cleaners' conduct code and incident reports.
 *
 * Reports never punish anyone automatically: a host's word alone is not proof,
 * and fake claims to get money back are a known marketplace abuse. Reports go
 * to Support with priority, and Support decides with the evidence (check-in
 * time, before/after photos, checklist, chat) whether to suspend an account.
 */
import { z } from 'zod';
import { BANNABLE, CONDUCT_VERSION, DomainError, damageCovered, gradeQuiz, type BookingMode, type CompensationBy, type Outcome, OUTCOMES, COMPENSATION_BY } from '@/core';
import { asService } from '@/lib/db/sql';
import { audit, staffIds, type BookingRow, type Deps } from './bookings';

export interface ConductAcceptance {
  /** quiz answers by question id */
  answers: Record<string, string | number | null | undefined>;
  /** "I read the code and commit to it" */
  conduct: boolean;
  /** "If I damage something I report it right away" */
  damage: boolean;
  /** consent to the identity, background, registry and reference checks */
  vetting: boolean;
}

export async function acceptConduct(deps: Deps, userId: string, a: ConductAcceptance) {
  if (!a.conduct || !a.damage || !a.vetting) throw new DomainError('Marca las tres casillas para confirmar el compromiso', 'invalid_input');
  if (gradeQuiz(a.answers).length) throw new DomainError('Hay respuestas que revisar en los casos prácticos. Lee la explicación e intenta de nuevo.', 'invalid_input');
  return asService(deps.sql, async (tx) => {
    const r = await tx.query(
      `update public.cleaner_profiles set conduct_version = $2, conduct_accepted_at = now(), training_passed_at = now() where user_id = $1 returning user_id`,
      [userId, CONDUCT_VERSION],
    );
    if (!r.length) throw new DomainError('Solo los limpiadores aceptan el código de conducta', 'forbidden');
    await audit(tx, userId, 'Aceptó el código de conducta', CONDUCT_VERSION);
  });
}

export const INCIDENT_KINDS = {
  accidental_damage: 'Daño accidental',
  property_damage: 'Daño en la propiedad',
  missing_item: 'Objeto faltante',
  safety: 'Seguridad',
  other: 'Otro',
} as const;
export type IncidentKind = keyof typeof INCIDENT_KINDS;
export const INCIDENT_KINDS_EN: Record<IncidentKind, string> = {
  accidental_damage: 'Accidental damage',
  property_damage: 'Damage to the property',
  missing_item: 'Missing item',
  safety: 'Safety',
  other: 'Other',
};

/** Which kinds each side can report. */
export const KINDS_BY_ROLE: Record<'client' | 'cleaner', IncidentKind[]> = {
  cleaner: ['accidental_damage', 'safety', 'other'],
  client: ['property_damage', 'missing_item', 'safety', 'other'],
};

const ReportInput = z.object({
  kind: z.enum(Object.keys(INCIDENT_KINDS) as [IncidentKind, ...IncidentKind[]]),
  detail: z.string().trim().min(10).max(2000),
});

/** Hosts can report up to this many days after the cleaning (missing items are often noticed later). */
export const CLIENT_REPORT_DAYS = 7;

export async function reportIncident(deps: Deps, userId: string, bookingId: string, raw: { kind: string; detail: string }) {
  const input = ReportInput.parse(raw);
  const now = deps.now ? deps.now() : new Date();
  return asService(deps.sql, async (tx) => {
    const [b] = await tx.query<BookingRow>('select * from public.bookings where id = $1', [bookingId]);
    if (!b) throw new DomainError('Reserva no encontrada', 'forbidden');
    const role = b.client_id === userId ? 'client' : b.cleaner_id === userId ? 'cleaner' : null;
    if (!role) throw new DomainError('No participas en esta reserva', 'forbidden');
    if (!KINDS_BY_ROLE[role].includes(input.kind)) throw new DomainError('Tipo de reporte no disponible', 'invalid_input');

    if (role === 'cleaner' && !['accepted', 'in_progress', 'submitted', 'disputed'].includes(b.status))
      throw new DomainError('Solo puedes reportar durante un trabajo activo', 'invalid_state');
    if (role === 'client') {
      const ok = ['in_progress', 'submitted', 'disputed', 'completed'].includes(b.status);
      const days = (now.getTime() - new Date(b.starts_at).getTime()) / 864e5;
      if (!ok || days > CLIENT_REPORT_DAYS)
        throw new DomainError(`Puedes reportar desde que empieza la limpieza y hasta ${CLIENT_REPORT_DAYS} días después`, 'invalid_state');
      // while the payment is still held, a missing item must go through the claim so the money stays retained
      if (input.kind === 'missing_item' && b.status === 'submitted')
        throw new DomainError('Usa "Reportar un problema" con el motivo "Falta un objeto": así el pago queda retenido mientras Soporte revisa.', 'invalid_input');
      if (input.kind === 'property_damage' && b.status === 'submitted')
        throw new DomainError('Usa "Reportar un problema" con el motivo de daños: así el pago queda retenido mientras Soporte revisa.', 'invalid_input');
    }

    const [{ id }] = await tx.query<{ id: number }>(
      `insert into public.incident_reports (booking_id, reporter_id, reporter_role, kind, detail) values ($1,$2,$3,$4,$5) returning id`,
      [bookingId, userId, role, input.kind, input.detail],
    );
    const label = INCIDENT_KINDS[input.kind];
    const who = role === 'client' ? 'El cliente' : 'El limpiador';
    await tx.query('insert into public.booking_events (booking_id, actor_id, text) values ($1,$2,$3)', [bookingId, userId, `${who} reportó: ${label}`]);

    const notify = async (uid: string | null, text: string) => {
      if (uid) await tx.query('insert into public.notifications (user_id, booking_id, text) values ($1,$2,$3)', [uid, bookingId, text]);
    };
    const urgent = input.kind === 'missing_item' || input.kind === 'safety' || input.kind === 'property_damage';
    for (const s of await staffIds(tx)) await notify(s, `${urgent ? 'URGENTE: ' : ''}${label} reportado en ${b.code}. Revisa la reserva y contacta a ambas partes.`);
    if (role === 'cleaner' && input.kind === 'accidental_damage')
      await notify(b.client_id, `Tu limpiador reportó un daño accidental en ${b.code}: "${input.detail.slice(0, 200)}". Soporte te contactará para coordinar.`);
    if (role === 'client' && input.kind === 'property_damage')
      await notify(b.cleaner_id, `El cliente reportó un daño en la propiedad después del turno ${b.code}. Soporte te contactará; si sabes algo, escríbelo en el chat de la reserva.`);
    if (role === 'client' && input.kind === 'missing_item')
      await notify(b.cleaner_id, `El cliente reportó que falta un objeto después del turno ${b.code}. Soporte te contactará; si viste algo, escríbelo en el chat de la reserva.`);
    await audit(tx, userId, `Reporte de incidente: ${label}`, `${b.code} #${id}`);
    return { id };
  });
}

const CloseInput = z
  .object({
    resolution: z.string().trim().min(5).max(2000),
    outcome: z.enum(Object.keys(OUTCOMES) as [Outcome, ...Outcome[]]),
    compensationClp: z.coerce.number().int().min(0).max(50_000_000).default(0),
    compensationBy: z.enum(Object.keys(COMPENSATION_BY) as [CompensationBy, ...CompensationBy[]]).optional(),
    ban: z.boolean().default(false),
  })
  .refine((v) => (v.compensationClp > 0) === (v.compensationBy != null), { path: ['compensationBy'], message: 'compensation' });

export type CloseIncidentInput = z.input<typeof CloseInput>;

/**
 * Support closes a report with an outcome and, when it applies, the amount paid
 * to the client and who paid it. Both sides are told the result. For a proven
 * theft or intentional damage Support may also close the cleaner's account and
 * block their RUT from signing up again.
 */
export async function closeIncident(deps: Deps, staffId: string, id: number, raw: CloseIncidentInput) {
  const parsed = CloseInput.safeParse(raw);
  if (!parsed.success) {
    const comp = parsed.error.issues.some((i) => i.path[0] === 'compensationBy');
    throw new DomainError(comp ? 'Indica quién paga la compensación (o deja el monto en 0)' : 'Explica cómo se resolvió (mínimo 5 caracteres)', 'invalid_input');
  }
  const input = parsed.data;
  if (input.ban && !BANNABLE.includes(input.outcome)) throw new DomainError('Solo un robo o daño intencional acreditado permite bloquear la cuenta', 'invalid_input');
  return asService(deps.sql, async (tx) => {
    const [s] = await tx.query<{ role: string }>('select role from public.profiles where id = $1', [staffId]);
    if (!s || !['support', 'admin'].includes(s.role)) throw new DomainError('Solo Soporte puede cerrar reportes', 'forbidden');
    const [r] = await tx.query<{ booking_id: string; reporter_id: string; reporter_role: string }>(
      `update public.incident_reports set status = 'closed', resolution = $2, outcome = $3, compensation_clp = $4, compensation_by = $5, closed_by = $6, closed_at = now()
        where id = $1 and status = 'open' returning booking_id, reporter_id, reporter_role`,
      [id, input.resolution, input.outcome, input.compensationClp || null, input.compensationBy ?? null, staffId],
    );
    if (!r) throw new DomainError('Reporte no encontrado o ya cerrado', 'invalid_state');
    const [b] = await tx.query<{ client_id: string; cleaner_id: string | null; code: string; mode: BookingMode }>('select client_id, cleaner_id, code, mode from public.bookings where id = $1', [r.booking_id]);
    if (input.compensationBy === 'naki_guarantee' && !damageCovered(b.mode))
      throw new DomainError('El cliente trajo a su propio limpiador: la Garantía Naki no cubre esta limpieza', 'invalid_input');
    const notify = (uid: string | null, text: string) =>
      uid ? tx.query('insert into public.notifications (user_id, booking_id, text) values ($1,$2,$3)', [uid, r.booking_id, text]) : null;

    const amount = input.compensationClp > 0 ? ` Compensación: $${input.compensationClp.toLocaleString('es-CL')}.` : '';
    await notify(r.reporter_id, `Soporte cerró tu reporte: ${input.resolution.slice(0, 300)}${amount}`);
    const other = r.reporter_role === 'client' ? b.cleaner_id : b.client_id;
    await notify(other, `Soporte cerró el reporte de la reserva ${b.code}: ${input.resolution.slice(0, 300)}`);

    if (input.ban && b.cleaner_id) {
      await tx.query('update public.profiles set suspended = true where id = $1', [b.cleaner_id]);
      await tx.query(
        `insert into public.banned_identities (rut_hash, reason, incident_id, created_by)
           select public.rut_hash(rut), $2, $3, $4 from public.profile_private where user_id = $1 and rut is not null
           on conflict (rut_hash) do nothing`,
        [b.cleaner_id, input.outcome, id, staffId],
      );
      await audit(tx, staffId, 'Cerró la cuenta y bloqueó el RUT', `${b.code} #${id}`);
    }
    await audit(tx, staffId, 'Cerró reporte de incidente', `#${id} · ${input.outcome}${amount}`);
  });
}

/** Garantía Naki: what was set aside from completed bookings (except with the host's own cleaner) vs. what was paid out (last 12 months). */
export async function guaranteeSummary(deps: Deps, reservePct: number) {
  return asService(deps.sql, async (tx) => {
    const [g] = await tx.query<{ gmv: number; paid: number; claims: number; open: number }>(
      `select
         (select coalesce(sum(total), 0)::bigint from public.bookings where status = 'completed' and mode <> 'byoc' and starts_at > now() - interval '12 months')::float8 gmv,
         (select coalesce(sum(compensation_clp), 0)::bigint from public.incident_reports where compensation_by = 'naki_guarantee' and closed_at > now() - interval '12 months')::float8 paid,
         (select count(*) from public.incident_reports where compensation_by = 'naki_guarantee' and closed_at > now() - interval '12 months')::int claims,
         (select count(*) from public.incident_reports where status = 'open' and kind in ('accidental_damage', 'property_damage', 'missing_item'))::int open`,
    );
    const reserved = Math.round(g.gmv * reservePct);
    return { reserved, paid: g.paid, balance: reserved - g.paid, claims: g.claims, open: g.open };
  });
}
