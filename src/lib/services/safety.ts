/**
 * Trust & safety: the cleaners' conduct code and incident reports.
 *
 * Reports never punish anyone automatically: a host's word alone is not proof,
 * and fake claims to get money back are a known marketplace abuse. Reports go
 * to Support with priority, and Support decides with the evidence (check-in
 * time, before/after photos, checklist, chat) whether to suspend an account.
 */
import { z } from 'zod';
import { CONDUCT_VERSION, DomainError } from '@/core';
import { asService } from '@/lib/db/sql';
import { audit, staffIds, type BookingRow, type Deps } from './bookings';

export async function acceptConduct(deps: Deps, userId: string) {
  return asService(deps.sql, async (tx) => {
    const r = await tx.query(
      `update public.cleaner_profiles set conduct_version = $2, conduct_accepted_at = now() where user_id = $1 returning user_id`,
      [userId, CONDUCT_VERSION],
    );
    if (!r.length) throw new DomainError('Solo los limpiadores aceptan el código de conducta', 'forbidden');
    await audit(tx, userId, 'Aceptó el código de conducta', CONDUCT_VERSION);
  });
}

export const INCIDENT_KINDS = {
  accidental_damage: 'Daño accidental',
  missing_item: 'Objeto faltante',
  safety: 'Seguridad',
  other: 'Otro',
} as const;
export type IncidentKind = keyof typeof INCIDENT_KINDS;
export const INCIDENT_KINDS_EN: Record<IncidentKind, string> = {
  accidental_damage: 'Accidental damage',
  missing_item: 'Missing item',
  safety: 'Safety',
  other: 'Other',
};

/** Which kinds each side can report. */
export const KINDS_BY_ROLE: Record<'client' | 'cleaner', IncidentKind[]> = {
  cleaner: ['accidental_damage', 'safety', 'other'],
  client: ['missing_item', 'safety', 'other'],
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
    const urgent = input.kind === 'missing_item' || input.kind === 'safety';
    for (const s of await staffIds(tx)) await notify(s, `${urgent ? 'URGENTE: ' : ''}${label} reportado en ${b.code}. Revisa la reserva y contacta a ambas partes.`);
    if (role === 'cleaner' && input.kind === 'accidental_damage')
      await notify(b.client_id, `Tu limpiador reportó un daño accidental en ${b.code}: "${input.detail.slice(0, 200)}". Soporte te contactará para coordinar.`);
    if (role === 'client' && input.kind === 'missing_item')
      await notify(b.cleaner_id, `El cliente reportó que falta un objeto después del turno ${b.code}. Soporte te contactará; si viste algo, escríbelo en el chat de la reserva.`);
    await audit(tx, userId, `Reporte de incidente: ${label}`, `${b.code} #${id}`);
    return { id };
  });
}

export async function closeIncident(deps: Deps, staffId: string, id: number, resolution: string) {
  const note = resolution.trim();
  if (note.length < 5 || note.length > 2000) throw new DomainError('Explica cómo se resolvió (mínimo 5 caracteres)', 'invalid_input');
  return asService(deps.sql, async (tx) => {
    const [s] = await tx.query<{ role: string }>('select role from public.profiles where id = $1', [staffId]);
    if (!s || !['support', 'admin'].includes(s.role)) throw new DomainError('Solo Soporte puede cerrar reportes', 'forbidden');
    const [r] = await tx.query<{ booking_id: string; reporter_id: string }>(
      `update public.incident_reports set status = 'closed', resolution = $2, closed_by = $3, closed_at = now() where id = $1 and status = 'open' returning booking_id, reporter_id`,
      [id, note, staffId],
    );
    if (!r) throw new DomainError('Reporte no encontrado o ya cerrado', 'invalid_state');
    await tx.query('insert into public.notifications (user_id, booking_id, text) values ($1,$2,$3)', [r.reporter_id, r.booking_id, `Soporte cerró tu reporte: ${note.slice(0, 300)}`]);
    await audit(tx, staffId, 'Cerró reporte de incidente', `#${id}`);
  });
}
