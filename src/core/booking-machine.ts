/**
 * Booking lifecycle + escrow-style settlement.
 *
 * Pure and deterministic: given a booking, an action, who performs it and the
 * current time, it returns the next booking state and the side effects the
 * server must apply (PSP payment instructions, ledger rows, notifications,
 * audit events). It never talks to a database or a payment provider.
 *
 * Money flow ("garantía"):
 *   1. The client's payment is AUTHORIZED by the PSP (held on their card); Naki does not custody it.
 *   2. The cleaner submits checklist + photos -> a review window starts (default 24 h).
 *   3. Client approves, or the window ends -> CAPTURE: cleaner receives cleanerPay (+bonus), Naki its fee+commission.
 *   4. Client disputes -> parties negotiate a refund % -> agreement or support decision ->
 *      capture the non-refunded part (void if 100 % refund).
 */
import { DEFAULT_SETTINGS, type PlatformSettings } from './settings';
import type {
  Actor,
  BookingState,
  DisputeReason,
  Effects,
  LedgerEntry,
  PaymentOp,
} from './types';
import { formatCLP, withKnownCleaner } from './pricing';
import { withCommission } from './loyalty';
import { replacementBoostHoursFor } from './client-levels';

export class DomainError extends Error {
  constructor(
    message: string,
    public code: 'forbidden' | 'invalid_state' | 'invalid_input' | 'too_early' | 'too_late' | 'conflict',
  ) {
    super(message);
    this.name = 'DomainError';
  }
}

export const SYSTEM: Actor = { id: 'system', role: 'system' };

export type BookingAction =
  /**
   * commissionPct: the accepting cleaner's loyalty commission, computed server-side from their track record.
   * knownCleaner: they are past the first cleanings with this host, so the host pays the regular fee.
   */
  | { type: 'accept'; hasScheduleConflict?: boolean; commissionPct?: number; commissionReason?: string; knownCleaner?: boolean }
  | { type: 'decline' }
  | { type: 'check_in' }
  | { type: 'submit'; evidence: { tasksDone: number; tasksTotal: number; afterPhotos: number } }
  | { type: 'approve'; rating?: number; tip?: number }
  | { type: 'auto_release' }
  | { type: 'open_dispute'; reason: DisputeReason; detail: string; refundPct: number }
  | { type: 'propose'; refundPct: number; message?: string }
  | { type: 'accept_proposal' }
  | { type: 'withdraw_dispute' }
  | { type: 'escalate' }
  | { type: 'resolve'; refundPct: number; note: string }
  | { type: 'reassign'; note: string }
  /** arrived: there are photos taken at the property although nobody checked in */
  | { type: 'report_no_show'; arrived?: boolean }
  | { type: 'cancel'; reason?: string; arrived?: boolean }
  // replacement guarantee (system only)
  | { type: 'boost_replacement' }
  | { type: 'release_request' }
  | { type: 'expire_unfilled' };

export interface TransitionResult {
  next: BookingState;
  effects: Effects;
}

const H = 3_600_000;
const REPLACEMENT_GRACE_HOURS = 12;
/** price with the platform's list commission again (after the cleaner who had a loyalty discount leaves) */
const listPrice = (b: BookingState) => withCommission(b.price, b.price.listCommissionPct ?? b.price.commissionPct);
const isPaid = (b: BookingState) => b.payment === 'authorized' || b.payment === 'captured';
const emptyEffects = (): Effects => ({ ledger: [], payments: [], notify: [], events: [] });

const isStaff = (a: Actor) => a.role === 'support' || a.role === 'admin';
const isClient = (b: BookingState, a: Actor) => a.role === 'client' && a.id === b.clientId;
const isAssignedCleaner = (b: BookingState, a: Actor) => a.role === 'cleaner' && a.id === b.cleanerId;

function forbid(cond: boolean, msg = 'No tienes permiso para esta acción'): asserts cond {
  if (!cond) throw new DomainError(msg, 'forbidden');
}
function requireStatus(b: BookingState, ...allowed: BookingState['status'][]) {
  if (!allowed.includes(b.status))
    throw new DomainError('Esta acción ya no está disponible porque la reserva cambió de estado. Revisa cómo está ahora.', 'invalid_state');
}
/** The cleaner accepted, the start time passed and there is no trace of them at the property. */
export function isNoShow(b: Pick<BookingState, 'status' | 'startsAt'>, now: Date, s: Pick<PlatformSettings, 'noShowMinutes'> = DEFAULT_SETTINGS, arrived = false) {
  return b.status === 'accepted' && !arrived && now.getTime() >= new Date(b.startsAt).getTime() + s.noShowMinutes * 60_000;
}
/** The cleaner checked in but never submitted the work, long after it should have ended. */
export function isUnfinished(b: Pick<BookingState, 'status' | 'startsAt' | 'checkedInAt' | 'price'>, now: Date, s: Pick<PlatformSettings, 'unfinishedHours'> = DEFAULT_SETTINGS) {
  const began = Math.max(new Date(b.startsAt).getTime(), b.checkedInAt ? new Date(b.checkedInAt).getTime() : 0);
  return b.status === 'in_progress' && now.getTime() >= began + (b.price.durationHours + s.unfinishedHours) * H;
}
function validPct(p: number) {
  if (!Number.isInteger(p) || p < 0 || p > 100)
    throw new DomainError('El porcentaje debe ser un entero entre 0 y 100', 'invalid_input');
}

/**
 * Split the held money given a refund percentage.
 * Invariant: charge - refund === cleanerPayout + platformNet
 */
export function computeSettlement(b: Pick<BookingState, 'price' | 'bonus'>, refundPct: number, opts: { includeBonus?: boolean } = {}) {
  validPct(refundPct);
  const p = refundPct / 100;
  const total = b.price.total;
  const refund = Math.round(total * p);
  const captured = total - refund;
  const bonus = opts.includeBonus === false ? 0 : b.bonus;
  const cleanerPayout = Math.round((b.price.cleanerPay + bonus) * (1 - p));
  const platformNet = captured - cleanerPayout; // may be negative when a bonus is subsidised
  return { total, refund, captured, cleanerPayout, platformNet };
}

function settlementEffects(
  b: BookingState,
  refundPct: number,
  label: string,
  opts: { includeBonus?: boolean } = {},
): { ledger: LedgerEntry[]; payments: PaymentOp[]; payout: number; refund: number } {
  const s = computeSettlement(b, refundPct, opts);
  const ledger: LedgerEntry[] = [
    { type: 'client_charge', amount: s.total, party: 'client', description: `Pago del cliente (${label})` },
  ];
  if (s.refund > 0)
    ledger.push({ type: 'client_refund', amount: s.refund, party: 'client', description: `Reembolso ${refundPct}% (${label})` });
  if (s.cleanerPayout > 0)
    ledger.push({ type: 'cleaner_payout', amount: s.cleanerPayout, party: 'cleaner', description: `Pago a la limpiadora (${label})` });
  if (s.platformNet > 0)
    ledger.push({ type: 'platform_revenue', amount: s.platformNet, party: 'platform', description: 'Tarifa y comisión de Naki' });
  else if (s.platformNet < 0)
    ledger.push({ type: 'platform_bonus_cost', amount: -s.platformNet, party: 'platform', description: 'Bono de urgencia financiado por Naki' });

  return { ledger, payments: paymentOps(b, s.captured, s.refund), payout: s.cleanerPayout, refund: s.refund };
}

/** Translate a settlement into PSP instructions depending on where the money currently is. */
function paymentOps(b: BookingState, captured: number, refund: number): PaymentOp[] {
  switch (b.payment) {
    case 'authorized':
      return captured > 0 ? [{ kind: 'capture', amount: captured }] : [{ kind: 'void' }];
    case 'captured':
      return refund > 0 ? [{ kind: 'refund', amount: refund }] : [];
    case 'pending':
      // nothing was held yet (booking far ahead); nothing to capture or refund
      return [];
    default:
      throw new DomainError(`No se puede liquidar un pago en estado "${b.payment}"`, 'invalid_state');
  }
}

function nextPaymentState(b: BookingState, ops: PaymentOp[]): BookingState['payment'] {
  let st = b.payment;
  for (const op of ops) {
    if (op.kind === 'capture') st = op.amount < b.price.total ? 'partially_refunded' : 'captured';
    if (op.kind === 'void') st = 'voided';
    if (op.kind === 'refund') st = op.amount >= b.price.total ? 'refunded' : 'partially_refunded';
  }
  return st;
}

export function transition(
  b: BookingState,
  action: BookingAction,
  actor: Actor,
  now: Date,
  s: PlatformSettings = DEFAULT_SETTINGS,
): TransitionResult {
  const next: BookingState = structuredClone(b);
  const fx = emptyEffects();
  const t = now.getTime();
  const startsAt = new Date(b.startsAt).getTime();

  const close = (refundPct: number, label: string, status: BookingState['status'], opts?: { includeBonus?: boolean }) => {
    const st = settlementEffects(b, refundPct, label, opts);
    fx.ledger.push(...st.ledger);
    fx.payments.push(...st.payments);
    next.payment = nextPaymentState(b, st.payments);
    next.status = status;
    return st;
  };

  switch (action.type) {
    case 'accept': {
      forbid(actor.role === 'cleaner', 'Solo limpiadores pueden aceptar trabajos');
      if (b.status === 'requested') forbid(b.cleanerId === actor.id, 'Esta solicitud es para otro limpiador');
      else requireStatus(b, 'open');
      if (!actor.verified)
        throw new DomainError('Completa tu verificación (identidad, referencias y cuenta de pago) antes de aceptar trabajos', 'forbidden');
      if (actor.invitedBy) forbid(actor.invitedBy === b.clientId, 'Este trabajo no está disponible para tu cuenta');
      // re-posted jobs (cleaner cancelled / support reassigned) carry a bonus and may be taken late the same day
      const grace = b.bonus > 0 ? REPLACEMENT_GRACE_HOURS * H : 0;
      if (t >= startsAt + grace) throw new DomainError('El horario del trabajo ya pasó', 'too_late');
      if (action.hasScheduleConflict) throw new DomainError('Se cruza con otro trabajo tuyo', 'conflict');
      next.cleanerId = actor.id;
      next.status = 'accepted';
      const listPct = b.price.listCommissionPct ?? b.price.commissionPct;
      next.price = withCommission(b.price, action.commissionPct ?? listPct, action.commissionReason);
      fx.events.push(
        next.price.commissionPct < listPct
          ? `Limpiador aceptó la reserva (comisión ${Math.round(next.price.commissionPct * 100)}%: ${next.price.commissionReason})`
          : 'Limpiador aceptó la reserva',
      );
      const agreed = next.price.total;
      if (action.knownCleaner) next.price = withKnownCleaner(next.price);
      const saved = agreed - next.price.total;
      // a held payment is simply captured for less; one already charged gets the difference back
      if (saved > 0 && b.payment === 'captured') fx.payments.push({ kind: 'refund', amount: saved });
      fx.notify.push({
        to: 'client',
        text: saved > 0
          ? `Tu limpieza fue confirmada. Ya pasaste las primeras limpiezas con este limpiador, así que tu tarifa bajó a ${formatCLP(next.price.fee)} y el total a ${formatCLP(next.price.total)}.`
          : 'Tu limpieza fue confirmada.',
      });
      break;
    }

    case 'decline': {
      requireStatus(b, 'requested');
      forbid(isAssignedCleaner(b, actor));
      next.cleanerId = null;
      next.status = 'open';
      next.mode = 'market';
      fx.events.push('Limpiador rechazó la solicitud directa; publicada en el marketplace');
      fx.notify.push({ to: 'client', text: 'Tu limpiador no está disponible. Publicamos el trabajo para otros limpiadores verificados.' });
      break;
    }

    case 'check_in': {
      requireStatus(b, 'accepted');
      forbid(isAssignedCleaner(b, actor));
      if (t < startsAt - s.checkInEarlyMinutes * 60_000)
        throw new DomainError('Aún es muy temprano para hacer check-in', 'too_early');
      if (b.payment !== 'authorized' && b.payment !== 'captured')
        throw new DomainError('El pago del cliente aún no está garantizado; no comiences el trabajo', 'invalid_state');
      next.status = 'in_progress';
      fx.events.push('Check-in realizado');
      fx.notify.push({ to: 'client', text: 'El limpiador llegó y comenzó la limpieza.' });
      break;
    }

    case 'submit': {
      requireStatus(b, 'in_progress');
      forbid(isAssignedCleaner(b, actor));
      const e = action.evidence;
      if (e.tasksTotal <= 0 || e.tasksDone < e.tasksTotal)
        throw new DomainError('Completa todas las tareas del checklist antes de enviar', 'invalid_input');
      if (e.afterPhotos < 1) throw new DomainError('Sube al menos una foto del resultado', 'invalid_input');
      next.status = 'submitted';
      next.submittedAt = now.toISOString();
      next.reviewDeadline = new Date(t + s.reviewHours * H).toISOString();
      fx.events.push('Limpieza enviada con evidencias');
      fx.notify.push({
        to: 'client',
        text: `La limpieza está lista. Tienes ${s.reviewHours} h para aprobarla o reportar un problema; después el pago se libera automáticamente.`,
      });
      break;
    }

    case 'approve': {
      requireStatus(b, 'submitted');
      forbid(isClient(b, actor));
      if (action.rating != null && (!Number.isInteger(action.rating) || action.rating < 1 || action.rating > 5))
        throw new DomainError('La calificación debe ser de 1 a 5', 'invalid_input');
      const tip = Math.round(action.tip ?? 0);
      if (tip < 0 || tip > 100_000) throw new DomainError('Propina inválida', 'invalid_input');
      const st = close(0, 'aprobado por el cliente', 'completed');
      if (tip > 0) {
        next.tip = tip;
        fx.payments.push({ kind: 'charge_tip', amount: tip });
        fx.ledger.push({ type: 'tip', amount: tip, party: 'cleaner', description: 'Propina del cliente (100% para la limpiadora)' });
      }
      fx.events.push('Cliente aprobó el trabajo; pago liberado');
      fx.notify.push({ to: 'cleaner', text: `Tu pago de ${formatCLP(st.payout + tip)} fue liberado.` });
      break;
    }

    case 'auto_release': {
      forbid(actor.role === 'system');
      requireStatus(b, 'submitted');
      if (!b.reviewDeadline || t < new Date(b.reviewDeadline).getTime())
        throw new DomainError('El plazo de revisión aún no vence', 'too_early');
      const st = close(0, 'liberación automática', 'completed');
      fx.events.push('Pago liberado automáticamente: venció el plazo de revisión');
      fx.notify.push({ to: 'cleaner', text: `Tu pago de ${formatCLP(st.payout)} fue liberado.` });
      fx.notify.push({ to: 'client', text: 'El plazo de revisión venció y el pago se liberó automáticamente.' });
      break;
    }

    case 'open_dispute': {
      requireStatus(b, 'submitted', 'in_progress');
      forbid(isClient(b, actor));
      if (b.status === 'in_progress' && !isUnfinished(b, now, s))
        throw new DomainError('La limpieza sigue en curso. Podrás abrir un reclamo si no la terminan a tiempo; si es urgente, repórtalo a Soporte.', 'too_early');
      if (b.reviewDeadline && t >= new Date(b.reviewDeadline).getTime())
        throw new DomainError('El plazo para reportar problemas ya venció', 'too_late');
      validPct(action.refundPct);
      if (action.refundPct === 0) throw new DomainError('Indica qué porcentaje de reembolso solicitas', 'invalid_input');
      const detail = action.detail.trim();
      if (detail.length < 10) throw new DomainError('Describe el problema (mínimo 10 caracteres)', 'invalid_input');
      // A missing item is not a price negotiation between the parties: Support takes it right away.
      const missing = action.reason === 'missing_item';
      next.status = 'disputed';
      next.dispute = {
        reason: action.reason,
        detail: detail.slice(0, 2000),
        openedAt: now.toISOString(),
        proposal: { by: 'client', refundPct: action.refundPct },
        escalated: missing,
        escalatedAt: missing ? now.toISOString() : null,
        resolution: null,
      };
      if (missing) {
        fx.events.push('Cliente reportó un objeto faltante: caso enviado directo a Soporte');
        fx.notify.push({
          to: 'cleaner',
          text: 'El cliente reportó que falta un objeto después de la limpieza. Soporte revisará el caso con las fotos y el registro del turno; tu pago queda retenido mientras tanto. Si viste algo o tienes información, agrégala al caso.',
        });
        fx.notify.push({ to: 'staff', text: `URGENTE: objeto faltante reportado en la reserva ${b.id}. Revisa evidencias y contacta a ambas partes.` });
        fx.notify.push({ to: 'client', text: 'Recibimos tu reporte. Soporte lo revisará con prioridad y el pago sigue retenido. Si crees que hubo un robo, también puedes hacer la denuncia en Carabineros o la PDI.' });
        break;
      }
      fx.events.push(`Cliente solicitó reembolso del ${action.refundPct}%`);
      fx.notify.push({
        to: 'cleaner',
        text: `El cliente reportó un problema y pide ${action.refundPct}% de reembolso. Puedes aceptar, contraproponer o pedir revisión de Soporte. El pago sigue retenido.`,
      });
      fx.notify.push({ to: 'staff', text: `Nuevo caso abierto en la reserva ${b.id}` });
      break;
    }

    case 'propose': {
      requireStatus(b, 'disputed');
      const d = b.dispute!;
      forbid(!d.escalated, 'El caso está en revisión de Soporte');
      const by = isClient(b, actor) ? 'client' : isAssignedCleaner(b, actor) ? 'cleaner' : null;
      forbid(by !== null);
      validPct(action.refundPct);
      next.dispute!.proposal = { by, refundPct: action.refundPct };
      fx.events.push(`${by === 'client' ? 'Cliente' : 'Limpiador'} propone ${action.refundPct}% de reembolso`);
      fx.notify.push({ to: by === 'client' ? 'cleaner' : 'client', text: `Nueva propuesta: ${action.refundPct}% de reembolso.` });
      break;
    }

    case 'accept_proposal': {
      requireStatus(b, 'disputed');
      const d = b.dispute!;
      forbid(!d.escalated, 'El caso está en revisión de Soporte');
      const by = isClient(b, actor) ? 'client' : isAssignedCleaner(b, actor) ? 'cleaner' : null;
      forbid(by !== null && by !== d.proposal.by, 'Solo la otra parte puede aceptar la propuesta');
      const pct = d.proposal.refundPct;
      close(pct, 'acuerdo entre las partes', pct >= 100 ? 'refunded' : 'completed');
      next.dispute!.resolution = { how: 'agreement', refundPct: pct, note: '', at: now.toISOString() };
      fx.events.push(`Acuerdo: reembolso del ${pct}%`);
      fx.notify.push({ to: 'client', text: `Caso cerrado por acuerdo: reembolso del ${pct}%.` });
      fx.notify.push({ to: 'cleaner', text: `Caso cerrado por acuerdo: reembolso del ${pct}% al cliente.` });
      break;
    }

    case 'withdraw_dispute': {
      requireStatus(b, 'disputed');
      forbid(isClient(b, actor));
      close(0, 'cliente retiró el reclamo', 'completed');
      next.dispute!.resolution = { how: 'agreement', refundPct: 0, note: 'Reclamo retirado', at: now.toISOString() };
      fx.events.push('Cliente retiró el reclamo; pago liberado');
      fx.notify.push({ to: 'cleaner', text: 'El cliente retiró el reclamo y tu pago fue liberado.' });
      break;
    }

    case 'escalate': {
      requireStatus(b, 'disputed');
      const d = b.dispute!;
      if (d.escalated) throw new DomainError('El caso ya está en revisión de Soporte', 'invalid_state');
      if (actor.role === 'system') {
        if (t - new Date(d.openedAt).getTime() < s.autoEscalateHours * H)
          throw new DomainError('Aún hay tiempo para negociar', 'too_early');
      } else forbid(isClient(b, actor) || isAssignedCleaner(b, actor) || isStaff(actor));
      next.dispute!.escalated = true;
      next.dispute!.escalatedAt = now.toISOString();
      fx.events.push(actor.role === 'system' ? 'Escalado automáticamente a Soporte (sin acuerdo)' : 'Caso escalado a Soporte');
      fx.notify.push({ to: 'staff', text: `El caso ${b.id} requiere revisión de Soporte` });
      fx.notify.push({ to: 'client', text: 'Tu caso fue escalado a Soporte. El pago sigue retenido.' });
      fx.notify.push({ to: 'cleaner', text: 'El caso fue escalado a Soporte. El pago sigue retenido.' });
      break;
    }

    case 'resolve': {
      requireStatus(b, 'disputed');
      forbid(isStaff(actor), 'Solo Soporte puede resolver casos');
      validPct(action.refundPct);
      const note = action.note.trim();
      if (note.length < 10) throw new DomainError('Explica la decisión a ambas partes (mínimo 10 caracteres)', 'invalid_input');
      close(action.refundPct, 'decisión de Soporte', action.refundPct >= 100 ? 'refunded' : 'completed');
      next.dispute!.resolution = { how: 'support', refundPct: action.refundPct, note, at: now.toISOString() };
      fx.events.push(`Soporte resolvió: reembolso del ${action.refundPct}%`);
      fx.notify.push({ to: 'client', text: `Soporte resolvió tu caso: reembolso del ${action.refundPct}%. ${note}` });
      fx.notify.push({ to: 'cleaner', text: `Soporte resolvió el caso: reembolso del ${action.refundPct}% al cliente. ${note}` });
      break;
    }

    case 'reassign': {
      // e.g. no-show: keep the client's money held and find another cleaner with a bonus
      requireStatus(b, 'disputed', 'accepted');
      forbid(isStaff(actor), 'Solo Soporte puede reasignar');
      if (b.cleanerId) fx.incident = { cleanerId: b.cleanerId, kind: 'no_show' };
      next.cleanerId = null;
      next.status = 'open';
      next.mode = 'market';
      next.dispute = null;
      next.submittedAt = null;
      next.reviewDeadline = null;
      next.price = listPrice(b);
      next.bonus = Math.round(next.price.cleanerPay * s.reassignBonusPct);
      fx.events.push(`Soporte reasignó la reserva con bono de ${formatCLP(next.bonus)}: ${action.note}`);
      fx.notify.push({ to: 'client', text: 'Soporte está reasignando tu limpieza a otro limpiador con prioridad.' });
      if (b.cleanerId) fx.notify.push({ to: b.cleanerId, text: 'Soporte retiró tu asignación de esta reserva.' });
      break;
    }

    case 'report_no_show': {
      // the client keeps the slot: same treatment as when Support reassigns the job
      requireStatus(b, 'accepted');
      forbid(isClient(b, actor));
      if (action.arrived)
        throw new DomainError('Hay fotos que muestran que el limpiador llegó. Escríbele por el chat o repórtalo a Soporte.', 'invalid_state');
      if (!isNoShow(b, now, s))
        throw new DomainError(`Puedes avisar que no llegó desde ${s.noShowMinutes} minutos después de la hora de inicio`, 'too_early');
      if (b.cleanerId) fx.incident = { cleanerId: b.cleanerId, kind: 'no_show' };
      next.cleanerId = null;
      next.status = 'open';
      next.mode = 'market';
      next.price = listPrice(b);
      next.bonus = Math.max(b.bonus, Math.round(next.price.cleanerPay * s.reassignBonusPct));
      fx.events.push('El cliente avisó que el limpiador no llegó; buscando reemplazo con prioridad');
      fx.notify.push({ to: 'staff', text: `URGENTE: el limpiador no llegó a la reserva ${b.id}. Se publicó de nuevo con bono; ayuda a encontrar reemplazo.` });
      if (b.cleanerId) fx.notify.push({ to: b.cleanerId, text: 'El cliente avisó que no llegaste a tu limpieza y la publicamos para otra persona. Si hubo un error o una emergencia, escribe a Soporte.' });
      break;
    }

    case 'cancel': {
      const hoursLeft = (startsAt - t) / H;
      if (isAssignedCleaner(b, actor)) {
        requireStatus(b, 'accepted');
        next.cleanerId = null;
        next.status = 'open';
        next.mode = 'market';
        next.price = listPrice(b);
        if (hoursLeft < s.freeCancelHours) {
          fx.incident = { cleanerId: actor.id, kind: 'late_cancel' };
          next.bonus = Math.max(b.bonus, Math.round(next.price.cleanerPay * s.lateCleanerCancelBonusPct));
        }
        fx.events.push(`El limpiador canceló${hoursLeft < s.freeCancelHours ? ' con poca anticipación' : ''}; buscando reemplazo`);
        fx.notify.push({ to: 'client', text: 'Tu limpiador canceló. Reemplazo garantizado: ya estamos buscando otro limpiador verificado y, si nadie toma el turno, te devolvemos el 100%.' });
        break;
      }
      forbid(isClient(b, actor) || isStaff(actor));
      requireStatus(b, 'requested', 'open', 'accepted');
      const noShow = isNoShow(b, now, s, action.arrived);
      if (b.status !== 'accepted' || hoursLeft >= s.freeCancelHours || isStaff(actor) || noShow) {
        // free cancellation: release the hold entirely
        if (b.payment === 'authorized') {
          fx.payments.push({ kind: 'void' });
          next.payment = 'voided';
        } else if (b.payment === 'captured') {
          fx.payments.push({ kind: 'refund', amount: b.price.total });
          next.payment = 'refunded';
        }
        next.status = 'cancelled';
        if (noShow && !isStaff(actor)) {
          if (b.cleanerId) fx.incident = { cleanerId: b.cleanerId, kind: 'no_show' };
          fx.events.push('Reserva cancelada sin costo: el limpiador no llegó');
          fx.notify.push({ to: 'staff', text: `El cliente canceló la reserva ${b.id} porque el limpiador no llegó. Se le devolvió el 100%.` });
        } else fx.events.push('Reserva cancelada sin costo');
        if (isStaff(actor)) fx.notify.push({ to: 'client', text: b.payment === 'pending' ? 'Soporte canceló tu reserva. No se te cobró nada.' : 'Soporte canceló tu reserva y te devolvemos el 100%.' });
      } else {
        // late cancellation by the client: compensate the cleaner who reserved the slot
        const refundPct = Math.round((1 - s.lateCancelPct) * 100);
        close(refundPct, 'cancelación tardía', 'cancelled', { includeBonus: false });
        fx.events.push(`Cancelación tardía: se cobra ${100 - refundPct}% para compensar al limpiador`);
      }
      // an unpaid direct request was never shown to the cleaner
      if (b.cleanerId && b.payment !== 'pending')
        fx.notify.push({ to: 'cleaner', text: isStaff(actor) ? 'Soporte canceló la reserva.' : fx.incident ? 'El cliente canceló porque no llegaste a tu limpieza. Si hubo un error o una emergencia, escribe a Soporte.' : 'El cliente canceló la reserva.' });
      break;
    }

    case 'boost_replacement': {
      // replacement guarantee: nobody has taken a paid job close to its start
      forbid(actor.role === 'system');
      requireStatus(b, 'open');
      if (!isPaid(b)) throw new DomainError('La reserva no está pagada', 'invalid_state');
      const boostHours = replacementBoostHoursFor(b.clientLevel, s);
      if ((startsAt - t) / H > boostHours) throw new DomainError('Aún hay tiempo para encontrar limpiador', 'too_early');
      const target = Math.round(b.price.cleanerPay * s.replacementBoostBonusPct);
      if (b.bonus >= target) throw new DomainError('El bono de reemplazo ya está activo', 'invalid_state');
      next.bonus = target;
      fx.events.push(`Garantía de reemplazo activada: bono de ${formatCLP(target)} para quien tome el turno`);
      fx.notify.push({ to: 'staff', text: `${b.clientLevel === 'pro' ? '[Cliente Pro] ' : ''}Turno ${b.id} sin limpiador a menos de ${boostHours} h del inicio: contacta limpiadoras disponibles.` });
      fx.notify.push({ to: 'client', text: 'Aún no hay limpiador confirmado: activamos la garantía de reemplazo con bono prioritario. Si nadie toma el turno, te devolvemos el 100%.' });
      break;
    }

    case 'release_request': {
      // the host's usual cleaner did not answer a direct request in time: open it to everyone
      forbid(actor.role === 'system');
      requireStatus(b, 'requested');
      if ((startsAt - t) / H > s.directRequestTimeoutHours) throw new DomainError('La limpiadora aún tiene tiempo para responder', 'too_early');
      const previous = b.cleanerId;
      next.cleanerId = null;
      next.status = 'open';
      next.mode = 'market';
      fx.events.push('La limpiadora elegida no respondió a tiempo; publicada para otros limpiadores verificados');
      fx.notify.push({ to: 'client', text: 'Tu limpiadora habitual no respondió a tiempo. Publicamos el turno para otros limpiadores verificados con el mismo checklist.' });
      if (previous) fx.notify.push({ to: previous, text: 'La solicitud directa venció y se publicó para otros limpiadores.' });
      break;
    }

    case 'expire_unfilled': {
      // last resort of the guarantee: no cleaner at all, the client gets everything back
      forbid(actor.role === 'system');
      requireStatus(b, 'open', 'requested');
      const grace = b.bonus > 0 ? REPLACEMENT_GRACE_HOURS * H : 0;
      if (t < startsAt + grace) throw new DomainError('Aún se puede asignar un limpiador', 'too_early');
      if (b.payment === 'authorized') {
        fx.payments.push({ kind: 'void' });
        next.payment = 'voided';
      } else if (b.payment === 'captured') {
        fx.payments.push({ kind: 'refund', amount: b.price.total });
        next.payment = 'refunded';
      }
      next.status = 'cancelled';
      next.cleanerId = null;
      fx.events.push('Sin limpiador disponible: reserva cancelada con devolución del 100%');
      fx.notify.push({ to: 'client', text: 'No logramos asignar un limpiador a tiempo. Cancelamos la reserva y te devolvemos el 100%. Te pedimos disculpas.' });
      fx.notify.push({ to: 'staff', text: `Reserva ${b.id} vencida sin limpiador: revisar cobertura de la comuna.` });
      break;
    }

    default: {
      const never: never = action;
      throw new DomainError(`Acción desconocida ${(never as { type: string }).type}`, 'invalid_input');
    }
  }

  return { next, effects: fx };
}

/** Which bookings the background job must act on right now. */
export function dueSystemAction(b: BookingState, now: Date, s: PlatformSettings = DEFAULT_SETTINGS): BookingAction | null {
  const t = now.getTime();
  const startsAt = new Date(b.startsAt).getTime();
  if ((b.status === 'open' || b.status === 'requested') && isPaid(b)) {
    const grace = b.bonus > 0 ? REPLACEMENT_GRACE_HOURS * H : 0;
    if (t >= startsAt + grace) return { type: 'expire_unfilled' };
    if (b.status === 'requested' && (startsAt - t) / H <= s.directRequestTimeoutHours) return { type: 'release_request' };
    if (b.status === 'open' && (startsAt - t) / H <= replacementBoostHoursFor(b.clientLevel, s) && b.bonus < Math.round(b.price.cleanerPay * s.replacementBoostBonusPct))
      return { type: 'boost_replacement' };
  }
  if (b.status === 'submitted' && b.reviewDeadline && t >= new Date(b.reviewDeadline).getTime()) return { type: 'auto_release' };
  if (b.status === 'disputed' && b.dispute && !b.dispute.escalated && t - new Date(b.dispute.openedAt).getTime() >= s.autoEscalateHours * H)
    return { type: 'escalate' };
  return null;
}
