/**
 * Monthly plan per property. While active, bookings for the property pay no client
 * fee, so a recurring host has nothing to gain by arranging turnovers privately.
 *
 * Billing today is by bank transfer: the host requests the plan, transfers the
 * monthly price with the plan code, and an admin records the payment, which
 * activates or extends the plan. Automatic card billing (Mercado Pago
 * subscriptions) can replace `recordPlanPayment` later without changing the rules.
 */
import { DomainError } from '@/core';
import { asService, type Sql } from '@/lib/db/sql';
import type { Deps } from './bookings';
import { loadSettings } from './bookings';
import { formatChile } from './time';

const DAY = 864e5;
const nowOf = (d: Deps) => (d.now ? d.now() : new Date());

export interface PlanRow {
  id: string;
  code: string;
  property_id: string;
  client_id: string;
  status: 'pending' | 'active' | 'cancelled' | 'expired';
  monthly_price: number;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
}

/** Whether a booking starting at `startsAt` falls inside the property's paid plan period. */
export async function planCovers(tx: Sql, propertyId: string, startsAt: Date): Promise<boolean> {
  const [r] = await tx.query<{ n: number }>(
    `select count(*)::int n from public.property_plans where property_id = $1 and status = 'active' and current_period_end >= $2`,
    [propertyId, startsAt.toISOString()],
  );
  return (r?.n ?? 0) > 0;
}

async function staffIds(tx: Sql) {
  return (await tx.query<{ id: string }>(`select id from public.profiles where role in ('support', 'admin') and not suspended`)).map((r) => r.id);
}

async function requireAdmin(tx: Sql, userId: string) {
  const [u] = await tx.query<{ role: string }>('select role from public.profiles where id = $1 and not suspended', [userId]);
  if (u?.role !== 'admin') throw new DomainError('Solo administradores pueden registrar pagos de planes', 'forbidden');
}

/** Host asks for the monthly plan on one of their properties. */
export async function requestPlan(deps: Deps, userId: string, propertyId: string) {
  return asService(deps.sql, async (tx) => {
    const [p] = await tx.query<{ id: string; name: string }>(
      `select pr.id, pr.name from public.properties pr join public.profiles u on u.id = pr.owner_id
        where pr.id = $1 and pr.owner_id = $2 and not pr.archived and u.role = 'client'`,
      [propertyId, userId],
    );
    if (!p) throw new DomainError('Propiedad no encontrada', 'forbidden');
    const [live] = await tx.query<PlanRow>(`select * from public.property_plans where property_id = $1 and status in ('pending', 'active')`, [propertyId]);
    if (live) throw new DomainError(live.status === 'active' ? 'Esta propiedad ya tiene el plan activo' : 'Ya solicitaste el plan; falta registrar tu transferencia', 'conflict');
    const settings = await loadSettings(tx);
    const [plan] = await tx.query<PlanRow>(
      `insert into public.property_plans (property_id, client_id, monthly_price) values ($1, $2, $3) returning *`,
      [propertyId, userId, settings.planMonthlyPrice],
    );
    for (const s of await staffIds(tx))
      await tx.query('insert into public.notifications (user_id, text) values ($1, $2)', [s, `Plan mensual solicitado para "${p.name}" (${plan.code}). Activa cuando llegue la transferencia.`]);
    return plan;
  });
}

/** Host stops the plan: a pending request is withdrawn; an active plan runs until the paid period ends. */
export async function cancelPlan(deps: Deps, userId: string, planId: string) {
  return asService(deps.sql, async (tx) => {
    const [plan] = await tx.query<PlanRow>(`select * from public.property_plans where id = $1 and client_id = $2`, [planId, userId]);
    if (!plan || !['pending', 'active'].includes(plan.status)) throw new DomainError('Plan no encontrado', 'forbidden');
    if (plan.status === 'pending')
      await tx.query(`update public.property_plans set status = 'cancelled', updated_at = now() where id = $1`, [planId]);
    else await tx.query(`update public.property_plans set cancel_at_period_end = true, updated_at = now() where id = $1`, [planId]);
    return plan.status === 'pending' ? 'cancelled' : 'ends_at_period_end';
  });
}

/** Admin records a bank transfer for a plan: activates it, or extends it by one period. */
export async function recordPlanPayment(deps: Deps, adminId: string, planId: string, transferRef: string) {
  const now = nowOf(deps);
  return asService(deps.sql, async (tx) => {
    await requireAdmin(tx, adminId);
    const ref = transferRef.trim();
    if (!ref) throw new DomainError('Indica el número de la transferencia', 'invalid_input');
    const [plan] = await tx.query<PlanRow>(`select * from public.property_plans where id = $1 for update`, [planId]);
    if (!plan || !['pending', 'active'].includes(plan.status)) throw new DomainError('Ese plan ya no está vigente', 'invalid_state');
    const settings = await loadSettings(tx);
    const currentEnd = plan.current_period_end ? new Date(plan.current_period_end) : null;
    const start = currentEnd && currentEnd > now ? currentEnd : now;
    const end = new Date(start.getTime() + settings.planPeriodDays * DAY);
    await tx.query(
      `update public.property_plans set status = 'active', current_period_end = $2, cancel_at_period_end = false, renewal_reminded_at = null, updated_at = now() where id = $1`,
      [planId, end.toISOString()],
    );
    await tx.query(
      `insert into public.plan_payments (plan_id, amount, transfer_ref, period_start, period_end, recorded_by) values ($1, $2, $3, $4, $5, $6)`,
      [planId, plan.monthly_price, ref.slice(0, 100), start.toISOString(), end.toISOString(), adminId],
    );
    await tx.query('insert into public.notifications (user_id, text) values ($1, $2)', [
      plan.client_id,
      `Recibimos el pago de tu plan ${plan.code}. Está activo hasta el ${formatChile(end, { day: 'numeric', month: 'long' })}: tus limpiezas de esa propiedad no pagan tarifa de servicio.`,
    ]);
    await tx.query('insert into public.audit_log (actor_id, action, detail) values ($1, $2, $3)', [adminId, 'Pago de plan mensual', `${plan.code} · $${plan.monthly_price} · ref ${ref}`]);
    return end;
  });
}

/** Run by the cron tick: renewal reminders and expiry of unpaid periods. */
export async function expirePlans(sql: Sql, now: Date) {
  return asService(sql, async (tx) => {
    const settings = await loadSettings(tx);
    const expired = await tx.query<PlanRow>(
      `update public.property_plans set status = 'expired', updated_at = now()
        where status = 'active' and current_period_end < $1 returning *`,
      [now.toISOString()],
    );
    for (const p of expired)
      if (!p.cancel_at_period_end)
        await tx.query('insert into public.notifications (user_id, text) values ($1, $2)', [p.client_id, `Tu plan ${p.code} venció. Las nuevas reservas de esa propiedad vuelven a pagar tarifa de servicio. Puedes reactivarlo cuando quieras.`]);
    const due = await tx.query<PlanRow>(
      `update public.property_plans set renewal_reminded_at = now(), updated_at = now()
        where status = 'active' and not cancel_at_period_end and renewal_reminded_at is null
          and current_period_end < $1::timestamptz + make_interval(days => $2) returning *`,
      [now.toISOString(), settings.planRenewalNoticeDays],
    );
    for (const p of due)
      await tx.query('insert into public.notifications (user_id, text) values ($1, $2)', [
        p.client_id,
        `Tu plan ${p.code} vence el ${formatChile(p.current_period_end!, { day: 'numeric', month: 'long' })}. Para renovarlo, transfiere $${p.monthly_price.toLocaleString('es-CL')} con el código ${p.code} en el comentario.`,
      ]);
    return { expired: expired.length, reminded: due.length };
  });
}
