/** Admin tools for client accounts: prepay by bank transfer (offices, property managers). */
import { DomainError } from '@/core';
import { asService } from '@/lib/db/sql';
import { loadSettings, refreshClientLevel, type Deps } from './bookings';

/**
 * Enable or disable prepay for a client account. Not advertised: an admin turns it on
 * for offices with invoices or property managers when they ask for a quote.
 */
export async function setPrepay(deps: Deps, adminId: string, email: string, enabled: boolean) {
  const now = deps.now ? deps.now() : new Date();
  return asService(deps.sql, async (tx) => {
    const [me] = await tx.query<{ role: string }>('select role from public.profiles where id = $1 and not suspended', [adminId]);
    if (me?.role !== 'admin') throw new DomainError('Solo administradores pueden habilitar el prepago', 'forbidden');
    const [u] = await tx.query<{ id: string; role: string; prepay_enabled: boolean }>(
      `select p.id, p.role, p.prepay_enabled from public.user_directory d join public.profiles p on p.id = d.id where lower(d.email) = lower($1)`,
      [email.trim()],
    );
    if (!u || u.role !== 'client') throw new DomainError('No hay un cliente con ese correo', 'invalid_input');
    if (u.prepay_enabled === enabled) return u.id;
    const settings = await loadSettings(tx);
    if (enabled && !settings.transferPayments) throw new DomainError('Método de pago no disponible', 'invalid_input');
    await tx.query('update public.profiles set prepay_enabled = $2 where id = $1', [u.id, enabled]);
    if (enabled) {
      const pts = Math.round(settings.prepayFeeDiscountPct * 100);
      await tx.query('insert into public.notifications (user_id, text) values ($1, $2)', [
        u.id, `Tu cuenta quedó habilitada para pagar por transferencia por adelantado: en esas reservas la tarifa de servicio baja ${pts} puntos.`]);
    }
    await refreshClientLevel(tx, u.id, settings, now);
    await tx.query('insert into public.audit_log (actor_id, action, detail) values ($1, $2, $3)', [adminId, enabled ? 'Prepago habilitado' : 'Prepago deshabilitado', email.trim()]);
    return u.id;
  });
}
