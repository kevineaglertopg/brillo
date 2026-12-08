import Link from 'next/link';
import { Badge, Flash, Stat, flashFrom } from '@/components/ui';
import { formatCLP } from '@/core/pricing';
import { requireMe } from '@/lib/auth';
import { adminOverview } from '@/lib/queries';
import { getSql } from '@/lib/db/postgres';
import { asService } from '@/lib/db/sql';
import { loadSettings } from '@/lib/services/bookings';
import { formatChile, payoutDueAt, payoutPromise } from '@/lib/services/time';
import { confirmTransferAction, markPayoutsAction, markRefundsAction, recordPlanPaymentAction, runTickAction, updateCleanerAction } from './actions';

export const metadata = { title: 'Administración' };

export default async function Admin({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireMe('admin');
  const [o, settings] = await Promise.all([adminOverview(), asService(getSql(), loadSettings)]);
  const now = new Date();
  // same-day payout promise: the oldest payout of each cleaner sets the deadline
  const byCleaner = Object.values(
    o.payouts.reduce<Record<string, { name: string; rut: string | null; total: number; ids: string[]; codes: string[]; due: Date }>>((acc, p) => {
      const due = payoutDueAt(p.created_at, settings.payoutCutoffHour);
      acc[p.recipient_id] ??= { name: p.full_name, rut: p.rut, total: 0, ids: [], codes: [], due };
      acc[p.recipient_id].total += p.amount;
      acc[p.recipient_id].ids.push(p.id);
      acc[p.recipient_id].codes.push(p.booking_code);
      if (due < acc[p.recipient_id].due) acc[p.recipient_id].due = due;
      return acc;
    }, {}),
  ).sort((a, b) => a.due.getTime() - b.due.getTime());
  const overdue = byCleaner.filter((c) => c.due < now).length;
  const expiringSoon = (end: string | null) => !!end && new Date(end).getTime() - now.getTime() < settings.planRenewalNoticeDays * 864e5;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">Administración</h1>
        <form action={runTickAction}><button className="btn btn-sm">Ejecutar tareas programadas ahora</button></form>
      </div>
      <Flash {...await flashFrom(searchParams)} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Completadas" value={o.kpi.completed} hint={`GMV ${formatCLP(o.kpi.gmv)}`} />
        <Stat label="Ingresos netos Brillo" value={formatCLP(o.rev.revenue)} />
        <Stat label="Retenido en garantía" value={formatCLP(o.rev.held)} hint="En el proveedor de pagos" />
        <Stat label="Por pagar a limpiadores" value={formatCLP(o.payouts.reduce((s, p) => s + p.amount, 0))} hint={overdue ? `⚠️ ${overdue} fuera de plazo` : 'Al día'} />
      </div>

      {(o.transfers.length > 0 || o.manualRefunds.length > 0) && (
        <section className="card border-amber-300">
          <h2 className="font-semibold">Transferencias bancarias</h2>
          <p className="muted mt-1 text-xs">Revisa la cuenta del banco. Confirma solo cuando el dinero haya llegado con el código de la reserva en el comentario.</p>
          {o.transfers.length > 0 && (
            <ul className="mt-3 space-y-2">
              {o.transfers.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3">
                  <div className="min-w-40 flex-1">
                    <Link href={`/app/reservas/${t.booking_id}`} className="font-semibold underline">{t.booking_code}</Link> · {t.client_name}
                    <div className="text-xs text-slate-500">Por recibir desde {formatChile(t.created_at)}{t.status === 'cancelled' && ' · reserva cancelada: si llega el dinero, devuélvelo'}</div>
                  </div>
                  <div className="font-bold tabular-nums">{formatCLP(t.amount)}</div>
                  <form action={confirmTransferAction}>
                    <input type="hidden" name="paymentId" value={t.id} />
                    <button className="btn btn-sm">Confirmar recibida</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          {o.manualRefunds.length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-semibold">Reembolsos por transferencia pendientes</h3>
              <ul className="mt-2 space-y-2">
                {o.manualRefunds.map((r) => (
                  <li key={r.id}>
                    <form action={markRefundsAction} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3">
                      <input type="hidden" name="ids" value={r.id} />
                      <div className="min-w-40 flex-1">
                        <Link href={`/app/reservas/${r.booking_id}`} className="font-semibold underline">{r.booking_code}</Link> · devolver a {r.client_name}
                      </div>
                      <div className="font-bold tabular-nums">{formatCLP(r.amount)}</div>
                      <input name="ref" className="input w-44" placeholder="N° de transferencia" required />
                      <button className="btn btn-sm">Marcar devuelto</button>
                    </form>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Pagos a limpiadores pendientes</h2>
          {o.payouts.length > 0 && <Link href="/api/admin/payouts.csv" className="btn btn-sm">Descargar CSV para el banco</Link>}
        </div>
        <p className="muted mt-1 text-xs">Se generan cuando se libera un pago. Compromiso: lo liberado antes de las {settings.payoutCutoffHour}:00 se transfiere el mismo día; lo posterior, al día siguiente antes de las 12:00. Transfiere y registra el número de operación.</p>
        {byCleaner.length ? (
          <div className="mt-3 space-y-2">
            {byCleaner.map((c) => (
              <form key={c.ids[0]} action={markPayoutsAction} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3">
                {c.ids.map((id) => <input key={id} type="hidden" name="ids" value={id} />)}
                <div className="min-w-40 flex-1">
                  <div className="font-semibold">{c.name}</div>
                  <div className="text-xs text-slate-500">RUT {c.rut ?? '⚠️ falta'} · {c.codes.join(', ')}</div>
                  <div className={`text-xs font-semibold ${c.due < now ? 'text-red-700' : 'text-slate-600'}`}>{c.due < now ? `Atrasado: vencía ${formatChile(c.due)}` : `Pagar ${payoutPromise(c.due, now)}`}</div>
                </div>
                <div className="font-bold tabular-nums">{formatCLP(c.total)}</div>
                <input name="ref" className="input w-44" placeholder="N° de transferencia" required />
                <button className="btn btn-sm">Marcar pagado</button>
              </form>
            ))}
          </div>
        ) : <p className="muted mt-2 text-sm">No hay pagos pendientes.</p>}
      </section>

      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Planes mensuales por propiedad</h2>
          <span className="text-xs text-slate-500">{o.planKpi.active} activos · {formatCLP(o.planKpi.mrr)}/mes</span>
        </div>
        <p className="muted mt-1 text-xs">Registra cada transferencia recibida con el código del plan: activa el plan o lo extiende {settings.planPeriodDays} días.</p>
        {o.plans.length ? (
          <ul className="mt-3 space-y-2">
            {o.plans.map((p) => (
              <li key={p.id}>
                <form action={recordPlanPaymentAction} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3">
                  <input type="hidden" name="planId" value={p.id} />
                  <div className="min-w-40 flex-1">
                    <div className="font-semibold">{p.code} · {p.property_name}</div>
                    <div className="text-xs text-slate-500">
                      {p.client_name} · {p.status === 'pending' ? `solicitado el ${formatChile(p.created_at)}` : `activo hasta ${formatChile(p.current_period_end!, { day: 'numeric', month: 'short' })}`}
                      {p.cancel_at_period_end && ' · no renovará'}
                      {p.status === 'active' && !p.cancel_at_period_end && expiringSoon(p.current_period_end) && <b className="text-amber-700"> · por vencer</b>}
                    </div>
                  </div>
                  <div className="font-bold tabular-nums">{formatCLP(p.monthly_price)}</div>
                  <input name="ref" className="input w-44" placeholder="N° de transferencia" required />
                  <button className="btn btn-sm">{p.status === 'pending' ? 'Activar' : 'Registrar renovación'}</button>
                </form>
              </li>
            ))}
          </ul>
        ) : <p className="muted mt-2 text-sm">No hay planes solicitados ni activos.</p>}
      </section>

      {o.quietPairs.length > 0 && (
        <section className="card border-amber-300">
          <h2 className="font-semibold">Clientes que dejaron de reservar con su limpiadora habitual</h2>
          <p className="muted mt-1 text-xs">Trabajaron juntos varias veces y el cliente no reserva hace más de {o.churnAlertDays} días: puede que estén acordando por fuera. Llama al cliente y ofrécele el plan mensual o la comisión reducida para su limpiadora.</p>
          <ul className="mt-2 space-y-1 text-sm">
            {o.quietPairs.map((q) => (
              <li key={`${q.client_id}-${q.cleaner_id}`}><b>{q.client_name}</b> con <b>{q.cleaner_name}</b> · {q.jobs} limpiezas · última {formatChile(q.last_at, { day: 'numeric', month: 'short' })}</li>
            ))}
          </ul>
        </section>
      )}

      {o.failedOps.length > 0 && (
        <section className="card border-red-200">
          <h2 className="font-semibold text-red-800">Operaciones de pago con problemas</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {o.failedOps.map((f) => (
              <li key={f.id}><Link href={`/app/reservas/${f.booking_id}`} className="font-semibold underline">{f.booking_code}</Link> · {f.op} {f.amount ? formatCLP(f.amount) : ''} · <span className="text-red-700">{f.last_error}</span></li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h2 className="font-semibold">Limpiadores</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wider text-slate-500">
              <tr><th className="py-2">Nombre</th><th>Estado</th><th>Verificación</th><th>Trabajos</th><th>Incidencias</th><th /></tr>
            </thead>
            <tbody>
              {o.cleaners.map((c) => (
                <tr key={c.user_id} className="border-t border-slate-100 align-top">
                  <td className="py-2"><b>{c.full_name || '—'}</b><br /><span className="text-xs text-slate-500">{c.email}</span></td>
                  <td>
                    <Badge className={c.verification_status === 'verified' ? 'bg-green-100 text-green-800' : c.verification_status === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}>{c.verification_status}</Badge>
                    {c.suspended && <Badge className="ml-1 bg-red-100 text-red-800">suspendido</Badge>}
                  </td>
                  <td colSpan={3} className="py-2">
                    <form action={updateCleanerAction} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <input type="hidden" name="userId" value={c.user_id} />
                      {([['id_verified', 'Cédula'], ['selfie_verified', 'Selfie'], ['background_checked', 'Antecedentes'], ['payout_ready', 'Cuenta/RUT']] as const).map(([k, l]) => (
                        <label key={k} className="flex items-center gap-1"><input type="checkbox" name={k} defaultChecked={c[k]} />{l}</label>
                      ))}
                      <span className="text-slate-500">· {c.jobs_completed} trabajos · {c.reliability_pct == null ? 'sin historial' : `${c.reliability_pct}% cumplimiento`} · {c.incidents} incidencias · {Number(c.rating_avg).toFixed(1)}★</span>
                      <select name="decision" className="input w-auto py-1 text-xs" defaultValue="">
                        <option value="">Guardar checks</option>
                        <option value="verify">Aprobar</option>
                        <option value="reject">Rechazar</option>
                        <option value={c.suspended ? 'unsuspend' : 'suspend'}>{c.suspended ? 'Reactivar' : 'Suspender'}</option>
                      </select>
                      <button className="btn btn-sm">Aplicar</button>
                    </form>
                  </td>
                  <td />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2 className="font-semibold">Auditoría</h2>
        <ul className="mt-2 space-y-1 text-xs">
          {o.audit.map((a, i) => (
            <li key={i}><span className="text-slate-500">{formatChile(a.created_at)}</span> · <b>{a.full_name ?? 'Sistema'}</b> · {a.action} <span className="text-slate-500">{a.detail}</span></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
