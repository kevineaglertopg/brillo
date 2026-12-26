import Link from 'next/link';
import { Badge, Flash, Stat, flashFrom } from '@/components/ui';
import { formatCLP } from '@/core/pricing';
import { requireMe } from '@/lib/auth';
import { adminOverview } from '@/lib/queries';
import { getSql } from '@/lib/db/postgres';
import { asService } from '@/lib/db/sql';
import { loadSettings } from '@/lib/services/bookings';
import { formatChile, payoutDueAt, payoutPromise } from '@/lib/services/time';
import { confirmTransferAction, markPayoutsAction, markRefundsAction, runTickAction, setPrepayAction, updateCleanerAction } from './actions';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Administración', 'Admin') };
}

const VERIFICATION: Record<string, [string, string]> = { pending: ['Pendiente', 'Pending'], in_review: ['En revisión', 'In review'], verified: ['Verificado', 'Verified'], rejected: ['Rechazado', 'Rejected'] };

export default async function Admin({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireMe('admin');
  const { t, tr, lang, locale } = await getI18n();
  const fmt = (x: Date | string, o?: Intl.DateTimeFormatOptions) => formatChile(x, o, locale);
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">{t('Administración', 'Admin')}</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/app/admin/metricas" className="btn btn-sm">📊 {t('Métricas y lista de espera', 'Metrics and waitlist')}</Link>
          <form action={runTickAction}><button className="btn btn-sm">{t('Ejecutar tareas programadas ahora', 'Run scheduled tasks now')}</button></form>
        </div>
      </div>
      <Flash {...await flashFrom(searchParams)} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('Completadas', 'Completed')} value={o.kpi.completed} hint={`GMV ${formatCLP(o.kpi.gmv)}`} />
        <Stat label={t('Ingresos netos Naki', 'Naki net revenue')} value={formatCLP(o.rev.revenue)} />
        <Stat label={t('Retenido en garantía', 'Held in escrow')} value={formatCLP(o.rev.held)} hint={t('En el proveedor de pagos', 'At the payment provider')} />
        <Stat label={t('Por pagar a limpiadores', 'Owed to cleaners')} value={formatCLP(o.payouts.reduce((s, p) => s + p.amount, 0))} hint={overdue ? `${overdue} ${t('fuera de plazo', 'overdue')}` : t('Al día', 'Up to date')} />
      </div>

      {(o.transfers.length > 0 || o.manualRefunds.length > 0) && (
        <section className="card border-amber-300">
          <h2 className="h2">{t('Transferencias bancarias', 'Bank transfers')}</h2>
          <p className="muted mt-1 text-xs">{t('Revisa la cuenta del banco. Confirma solo cuando el dinero haya llegado con el código de la reserva en el comentario.', 'Check the bank account. Only confirm once the money has arrived with the booking code in the comment.')}</p>
          {o.transfers.length > 0 && (
            <ul className="mt-3 space-y-2">
              {o.transfers.map((tx) => (
                <li key={tx.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3">
                  <div className="min-w-40 flex-1">
                    <Link href={`/app/reservas/${tx.booking_id}`} className="link">{tx.booking_code}</Link> · {tx.client_name}
                    <div className="text-xs text-slate-500">{t('Por recibir desde', 'Expected since')} {fmt(tx.created_at)}{tx.status === 'cancelled' && t(' · reserva cancelada: si llega el dinero, devuélvelo', ' · booking cancelled: if the money arrives, return it')}</div>
                  </div>
                  <div className="font-bold tabular-nums">{formatCLP(tx.amount)}</div>
                  <form action={confirmTransferAction}>
                    <input type="hidden" name="paymentId" value={tx.id} />
                    <button className="btn btn-sm">{t('Confirmar recibida', 'Confirm received')}</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          {o.manualRefunds.length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-semibold">{t('Reembolsos por transferencia pendientes', 'Pending transfer refunds')}</h3>
              <ul className="mt-2 space-y-2">
                {o.manualRefunds.map((r) => (
                  <li key={r.id}>
                    <form action={markRefundsAction} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3">
                      <input type="hidden" name="ids" value={r.id} />
                      <div className="min-w-40 flex-1">
                        <Link href={`/app/reservas/${r.booking_id}`} className="link">{r.booking_code}</Link> · {t('devolver a', 'refund to')} {r.client_name}
                      </div>
                      <div className="font-bold tabular-nums">{formatCLP(r.amount)}</div>
                      <input name="ref" className="input w-44" placeholder={t('N° de transferencia', 'Transfer no.')} required />
                      <button className="btn btn-sm">{t('Marcar devuelto', 'Mark refunded')}</button>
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
          <h2 className="h2">{t('Pagos a limpiadores pendientes', 'Pending cleaner payouts')}</h2>
          {o.payouts.length > 0 && <a href="/api/admin/payouts.csv" className="btn btn-sm">{t('Descargar CSV para el banco', 'Download CSV for the bank')}</a>}
        </div>
        <p className="muted mt-1 text-xs">{t(`Se generan cuando se libera un pago. Compromiso: lo liberado antes de las ${settings.payoutCutoffHour}:00 se transfiere el mismo día; lo posterior, al día siguiente antes de las 12:00. Transfiere y registra el número de operación.`, `Created when a payment is released. Promise: anything released before ${settings.payoutCutoffHour}:00 is transferred the same day; later releases, the next day before 12:00. Transfer and record the operation number.`)}</p>
        {byCleaner.length ? (
          <div className="mt-3 space-y-2">
            {byCleaner.map((c) => (
              <form key={c.ids[0]} action={markPayoutsAction} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3">
                {c.ids.map((id) => <input key={id} type="hidden" name="ids" value={id} />)}
                <div className="min-w-40 flex-1">
                  <div className="font-semibold">{c.name}</div>
                  <div className="text-xs text-slate-500">RUT {c.rut ?? t('falta', 'missing')} · {c.codes.join(', ')}</div>
                  <div className={`text-xs font-semibold ${c.due < now ? 'text-red-700' : 'text-slate-600'}`}>{c.due < now ? `${t('Atrasado: vencía', 'Late: was due')} ${fmt(c.due)}` : `${t('Pagar', 'Pay')} ${payoutPromise(c.due, now, lang)}`}</div>
                </div>
                <div className="font-bold tabular-nums">{formatCLP(c.total)}</div>
                <input name="ref" className="input w-44" placeholder={t('N° de transferencia', 'Transfer no.')} required />
                <button className="btn btn-sm">{t('Marcar pagado', 'Mark paid')}</button>
              </form>
            ))}
          </div>
        ) : <p className="muted mt-2 text-sm">{t('No hay pagos pendientes.', 'No pending payouts.')}</p>}
      </section>

      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="h2">{settings.transferPayments ? t('Clientes frecuentes y prepago', 'Frequent clients and prepay') : t('Clientes frecuentes', 'Frequent clients')}</h2>
          <span className="text-xs text-slate-500">{o.levels.plus} Plus · {o.levels.pro} Pro</span>
        </div>
        <p className="muted mt-1 text-xs">{t(`Los niveles se ganan solos (Plus desde ${settings.clientPlusTurns} turnos en ${settings.clientLevelWindowDays} días, Pro desde ${settings.clientProTurns}) y no se publican.${settings.transferPayments ? ` El prepago por transferencia baja la tarifa ${Math.round(settings.prepayFeeDiscountPct * 100)} puntos: habilítalo solo para oficinas con factura o administradores que lo pidan.` : ''}`, `Levels are earned automatically (Plus from ${settings.clientPlusTurns} jobs in ${settings.clientLevelWindowDays} days, Pro from ${settings.clientProTurns}) and aren't advertised.${settings.transferPayments ? ` Prepay by transfer lowers the fee by ${Math.round(settings.prepayFeeDiscountPct * 100)} points: only enable it for offices that need an invoice or property managers who ask for it.` : ''}`)}</p>
        {settings.transferPayments && <form action={setPrepayAction} className="mt-3 flex flex-wrap items-center gap-2">
          <input name="email" type="email" className="input w-64" placeholder={t('correo del cliente', 'client email')} required />
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="enabled" defaultChecked />{t('Prepago habilitado', 'Prepay enabled')}</label>
          <button className="btn btn-sm">{t('Guardar', 'Save')}</button>
        </form>}
        {o.prepayAccounts.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {o.prepayAccounts.map((c) => (
              <li key={c.id}><b>{c.full_name}</b> <span className="text-xs text-slate-500">{c.email} · {t('nivel', 'level')} {c.client_level}</span></li>
            ))}
          </ul>
        )}
      </section>

      {o.quietPairs.length > 0 && (
        <section className="card border-amber-300">
          <h2 className="h2">{t('Clientes que dejaron de reservar con su limpiadora habitual', 'Clients who stopped booking with their usual cleaner')}</h2>
          <p className="muted mt-1 text-xs">{t(`Trabajaron juntos varias veces y el cliente no reserva hace más de ${o.churnAlertDays} días: puede que estén acordando por fuera. Llama al cliente para saber cómo le fue y recordarle la garantía y el reemplazo que tiene en la app.`, `They worked together several times and the client hasn't booked in over ${o.churnAlertDays} days: they may be arranging it outside the app. Call the client to ask how it went and remind them of the guarantee and replacement they get in the app.`)}</p>
          <ul className="mt-2 space-y-1 text-sm">
            {o.quietPairs.map((q) => (
              <li key={`${q.client_id}-${q.cleaner_id}`}><b>{q.client_name}</b> {t('con', 'with')} <b>{q.cleaner_name}</b> · {q.jobs} {t('limpiezas', 'cleanings')} · {t('última', 'last')} {fmt(q.last_at, { day: 'numeric', month: 'short' })}</li>
            ))}
          </ul>
        </section>
      )}

      {o.failedOps.length > 0 && (
        <section className="card border-red-200">
          <h2 className="font-semibold text-red-800">{t('Operaciones de pago con problemas', 'Payment operations with problems')}</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {o.failedOps.map((f) => (
              <li key={f.id}><Link href={`/app/reservas/${f.booking_id}`} className="link">{f.booking_code}</Link> · {f.op} {f.amount ? formatCLP(f.amount) : ''} · <span className="text-red-700">{tr(f.last_error)}</span></li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h2 className="h2">{t('Limpiadores', 'Cleaners')}</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs text-slate-500">
              <tr><th className="py-2">{t('Nombre', 'Name')}</th><th>{t('Estado', 'Status')}</th><th>{t('Verificación', 'Verification')}</th><th>{t('Trabajos', 'Jobs')}</th><th>{t('Incidencias', 'Incidents')}</th><th /></tr>
            </thead>
            <tbody>
              {o.cleaners.map((c) => (
                <tr key={c.user_id} className="border-t border-slate-100 align-top">
                  <td className="py-2"><b>{c.full_name || '—'}</b><br /><span className="text-xs text-slate-500">{c.email}</span></td>
                  <td>
                    <Badge className={c.verification_status === 'verified' ? 'bg-green-100 text-green-800' : c.verification_status === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}>{VERIFICATION[c.verification_status] ? t(...VERIFICATION[c.verification_status]) : c.verification_status}</Badge>
                    {c.suspended && <Badge className="ml-1 bg-red-100 text-red-800">{t('suspendido', 'suspended')}</Badge>}
                    <div className="mt-1 text-[11px] text-slate-500">{c.conduct_ok ? t('✅ Compromiso y prueba', '✅ Commitment and quiz') : t('⬜ Falta el compromiso y la prueba', '⬜ Commitment and quiz pending')}</div>
                  </td>
                  <td colSpan={3} className="py-2">
                    <form action={updateCleanerAction} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <input type="hidden" name="userId" value={c.user_id} />
                      {([['id_verified', t('Cédula', 'ID card')], ['selfie_verified', 'Selfie'], ['background_checked', t('Antecedentes (opcional)', 'Record certificate (optional)')], ['minors_registry_checked', t('Reg. inhabilidades', 'Minors registry')], ['references_checked', t('Referencias', 'References')], ['payout_ready', t('Cuenta/RUT', 'Account/RUT')]] as const).map(([k, l]) => (
                        <label key={k} className="flex items-center gap-1"><input type="checkbox" name={k} defaultChecked={c[k]} />{l}</label>
                      ))}
                      <label className="flex items-center gap-1" title={t('Fecha en que revisaste el certificado (vence en 12 meses). No se guarda el documento.', 'Date you checked the certificate (expires in 12 months). The document is not kept.')}>{t('revisado el', 'checked on')}<input type="date" name="background_checked_at" defaultValue={c.background_checked_at ?? ''} className="input w-auto py-0.5 text-xs" /></label>
                      <span className="text-slate-500">· {c.jobs_completed} {t('trabajos', 'jobs')} · {c.reliability_pct == null ? t('sin historial', 'no history') : `${c.reliability_pct}% ${t('cumplimiento', 'reliability')}`} · {c.incidents} {t('incidencias', 'incidents')} · {Number(c.rating_avg) > 0 ? `${Number(c.rating_avg).toFixed(1)}★` : t('sin calificaciones', 'no ratings')}</span>
                      {c.faults > 0 && <Badge className="bg-red-100 text-red-800">{t(`${c.faults} falta(s) por daños o robo`, `${c.faults} damage/theft fault(s)`)}</Badge>}
                      <select name="decision" className="input w-auto py-1 text-xs" defaultValue="">
                        <option value="">{t('Guardar checks', 'Save checks')}</option>
                        <option value="verify">{t('Aprobar', 'Approve')}</option>
                        <option value="reject">{t('Rechazar', 'Reject')}</option>
                        <option value={c.suspended ? 'unsuspend' : 'suspend'}>{c.suspended ? t('Reactivar', 'Reactivate') : t('Suspender', 'Suspend')}</option>
                      </select>
                      <button className="btn btn-sm">{t('Aplicar', 'Apply')}</button>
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
        <h2 className="h2">{t('Auditoría', 'Audit log')}</h2>
        <ul className="mt-2 space-y-1 text-xs">
          {o.audit.map((a, i) => (
            <li key={i}><span className="text-slate-500">{fmt(a.created_at)}</span> · <b>{a.full_name ?? t('Sistema', 'System')}</b> · {tr(a.action)} <span className="text-slate-500">{a.detail}</span></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
