import Link from 'next/link';
import { Badge, Empty, Flash, flashFrom } from '@/components/ui';
import { formatCLP } from '@/core/pricing';
import { requireMe } from '@/lib/auth';
import { disputeQueue, openIncidentReports, recentIncidents } from '@/lib/queries';
import { closeIncidentReportAction, excuseIncidentAction } from './actions';
import { INCIDENT_KINDS, INCIDENT_KINDS_EN, guaranteeSummary, type IncidentKind } from '@/lib/services/safety';
import { COMPENSATION_BY, OUTCOMES, damageCovered } from '@/core/damage-policy';
import { getSql } from '@/lib/db/postgres';
import { asService } from '@/lib/db/sql';
import { loadSettings } from '@/lib/services/bookings';
import { deps } from '@/lib/server';
import { formatChile } from '@/lib/services/time';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Casos', 'Cases') };
}

const REASONS: Record<string, [string, string]> = { incomplete: ['Limpieza incompleta', 'Incomplete cleaning'], quality: ['Calidad', 'Quality'], damage: ['Daños', 'Damage'], missing_item: ['🚨 Objeto faltante', '🚨 Missing item'], no_show: ['No se presentó', 'No-show'], late: ['Atraso', 'Late'], other: ['Otro', 'Other'] };

export default async function Cases({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe('support', 'admin');
  const { t, lang, locale } = await getI18n();
  const fmt = (x: Date | string) => formatChile(x, undefined, locale);
  const [cases, incidents, reports, settings] = await Promise.all([disputeQueue(me.id), recentIncidents(me.id), openIncidentReports(me.id), asService(getSql(), loadSettings)]);
  const g = await guaranteeSummary(deps(), settings.guaranteeReservePct);
  const pick = (x: [string, string]) => (lang === 'en' ? x[1] : x[0]);
  return (
    <div className="space-y-4">
      <h1 className="h1">{t('Casos', 'Cases')}</h1>
      <Flash {...await flashFrom(searchParams)} />
      <section className="card">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="h2">{t('Garantía Naki (últimos 12 meses)', 'Naki guarantee (last 12 months)')}</h2>
          <span className="text-xs text-slate-500">{t(`Tope por evento ${formatCLP(settings.damageGuaranteeCapClp)} · se aparta el ${Math.round(settings.guaranteeReservePct * 1000) / 10}% de cada limpieza completada, salvo con limpiador propio`, `Cap per event ${formatCLP(settings.damageGuaranteeCapClp)} · ${Math.round(settings.guaranteeReservePct * 1000) / 10}% of each completed cleaning is set aside, except with the host's own cleaner`)}</span>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div><dt className="text-xs text-slate-600">{t('Apartado', 'Set aside')}</dt><dd className="text-lg font-bold tabular-nums">{formatCLP(g.reserved)}</dd></div>
          <div><dt className="text-xs text-slate-600">{t('Pagado a clientes', 'Paid to clients')}</dt><dd className="text-lg font-bold tabular-nums">{formatCLP(g.paid)}</dd><dd className="text-xs text-slate-500">{g.claims} {t('casos', 'cases')}</dd></div>
          <div><dt className="text-xs text-slate-600">{t('Saldo', 'Balance')}</dt><dd className={`text-lg font-bold tabular-nums ${g.balance < 0 ? 'text-red-700' : ''}`}>{formatCLP(g.balance)}</dd></div>
          <div><dt className="text-xs text-slate-600">{t('Reportes de daño o pérdida abiertos', 'Open damage or loss reports')}</dt><dd className="text-lg font-bold tabular-nums">{g.open}</dd></div>
        </dl>
        <p className="muted mt-2 text-xs">{t('Es un cálculo para planificar, no una cuenta bancaria separada. Si el saldo queda negativo, conviene subir el porcentaje o contratar un seguro.', 'This is a planning estimate, not a separate bank account. If the balance goes negative, raise the percentage or get insurance.')}</p>
      </section>
      {reports.length > 0 && (
        <section className="card border-red-300">
          <h2 className="h2 text-red-800">{t('Reportes de seguridad abiertos', 'Open safety reports')} ({reports.length})</h2>
          <p className="muted mt-1 text-xs">{t('Objetos faltantes, daños y seguridad primero. No castigues a nadie solo por un reporte: revisa la hora de check-in, las fotos del antes y el después, el checklist y el chat, y habla con ambas partes. Al cerrar, elige el resultado: ambas partes reciben el aviso. Solo un robo o daño intencional acreditado permite cerrar la cuenta y bloquear el RUT.', "Missing items, damage and safety first. Don't punish anyone on a report alone: check the check-in time, the before and after photos, the checklist and the chat, and talk to both sides. When closing, pick the outcome: both sides are notified. Only a proven theft or intentional damage allows closing the account and blocking the RUT.")}</p>
          <ul className="mt-3 space-y-2">
            {reports.map((r) => (
              <li key={r.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className={['missing_item', 'safety', 'property_damage'].includes(r.kind) ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}>{t(INCIDENT_KINDS[r.kind as IncidentKind], INCIDENT_KINDS_EN[r.kind as IncidentKind])}</Badge>
                  <Link href={`/app/reservas/${r.booking_id}`} className="font-semibold underline">{r.booking_code}</Link>
                  <span className="text-xs text-slate-500">{t('reporta', 'reported by')} {r.reporter_name} ({r.reporter_role === 'client' ? t('cliente', 'client') : t('limpiador', 'cleaner')}) · {r.client_name} → {r.cleaner_name ?? '—'} · {fmt(r.created_at)}</span>
                </div>
                <p className="mt-1 text-slate-700">{r.detail}</p>
                {!damageCovered(r.mode) && <p className="mt-2 text-xs font-semibold text-amber-800">{t('El cliente trajo a su propio limpiador: sin cobertura de daños.', 'The client brought their own cleaner: no damage cover.')}</p>}
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-semibold text-brand-700">{t('Cerrar con resultado', 'Close with an outcome')}</summary>
                  <form action={closeIncidentReportAction} className="mt-2 grid gap-2 sm:grid-cols-2">
                    <input type="hidden" name="id" value={r.id} />
                    <label className="label">{t('Resultado', 'Outcome')}
                      <select name="outcome" className="input" required defaultValue="">
                        <option value="" disabled>—</option>
                        {Object.entries(OUTCOMES).map(([k, v]) => <option key={k} value={k}>{pick(v)}</option>)}
                      </select>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="label">{t('Compensación (CLP)', 'Compensation (CLP)')}<input name="compensation" inputMode="numeric" className="input" placeholder="0" /></label>
                      <label className="label">{t('La paga', 'Paid by')}
                        <select name="compensationBy" className="input" defaultValue="">
                          <option value="">—</option>
                          {Object.entries(COMPENSATION_BY).filter(([k]) => k !== 'naki_guarantee' || damageCovered(r.mode)).map(([k, v]) => <option key={k} value={k}>{pick(v)}</option>)}
                        </select>
                      </label>
                    </div>
                    <input name="resolution" className="input sm:col-span-2" placeholder={t('Qué se revisó y cómo se resolvió (se envía a ambas partes)', 'What was checked and how it was resolved (sent to both sides)')} required minLength={5} maxLength={2000} />
                    <label className="flex items-start gap-2 text-xs text-red-800 sm:col-span-2"><input type="checkbox" name="ban" className="mt-0.5" />{t('Robo o daño intencional acreditado: cerrar la cuenta del limpiador y bloquear su RUT', 'Proven theft or intentional damage: close the cleaner’s account and block their RUT')}</label>
                    <button className="btn btn-sm sm:col-span-2">{t('Cerrar reporte', 'Close report')}</button>
                  </form>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="muted text-sm">{t('Primero los escalados. Mientras un caso está abierto, el pago sigue retenido por el proveedor.', 'Escalated cases first. While a case is open, the payment stays on hold with the provider.')}</p>
      {cases.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {cases.map((c) => (
            <li key={c.id}>
              <Link href={`/app/reservas/${c.id}`} className="card block hover:border-slate-300">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex-1 font-semibold">{c.property_name}</span>
                  {c.dispute?.escalated ? <Badge className="bg-red-100 text-red-800">{t('Escalado', 'Escalated')}</Badge> : <Badge className="bg-amber-100 text-amber-800">{t('Negociando', 'Negotiating')}</Badge>}
                </div>
                <p className="mt-1 text-xs text-slate-500">{c.code} · {c.client_name} → {c.cleaner_name} · {fmt(c.starts_at)}</p>
                <p className="mt-2 text-sm">{REASONS[c.dispute?.reason] ? t(...REASONS[c.dispute?.reason]) : t('Reclamo', 'Claim')}: <span className="text-slate-600">{c.dispute?.detail}</span></p>
                <p className="mt-2 text-sm">{t('Propuesta actual:', 'Current proposal:')} <b>{c.dispute?.proposal?.refundPct}%</b> ({c.dispute?.proposal?.by === 'client' ? t('cliente', 'client') : t('limpiador', 'cleaner')}) · total {formatCLP(c.total)}</p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title={t('No hay casos abiertos 🎉', 'No open cases 🎉')} />
      )}

      <section className="space-y-3 pt-4">
        <h2 className="h2">{t('Incidencias de limpiadores', 'Cleaner incidents')}</h2>
        <p className="muted text-sm">{t('Cancelaciones con menos de 24 h e inasistencias. No hay multas: solo bajan el índice de cumplimiento. Justifica las de fuerza mayor (por ejemplo, con certificado médico).', 'Cancellations with less than 24 h notice and no-shows. There are no fines: they only lower the reliability score. Excuse emergencies (for example, with a medical certificate).')}</p>
        {incidents.length ? (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {incidents.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <div className="min-w-48 flex-1">
                  <b>{i.cleaner_name}</b> · {i.kind === 'late_cancel' ? t('Canceló con menos de 24 h', 'Cancelled with less than 24 h notice') : t('No se presentó', "Didn't show up")}
                  {i.booking_id && <> · <Link href={`/app/reservas/${i.booking_id}`} className="underline">{i.booking_code}</Link></>}
                  <div className="text-xs text-slate-500">{fmt(i.created_at)}{i.excused && ` · ${t('Justificada', 'Excused')}: ${i.note}`}</div>
                </div>
                {i.excused ? (
                  <Badge className="bg-green-100 text-green-800">{t('Justificada', 'Excused')}</Badge>
                ) : (
                  <form action={excuseIncidentAction} className="flex w-full gap-2 sm:w-auto">
                    <input type="hidden" name="incidentId" value={i.id} />
                    <input name="note" className="input min-w-0 flex-1 sm:w-56" placeholder={t('Motivo (ej. certificado médico)', 'Reason (e.g. medical certificate)')} required minLength={3} maxLength={500} />
                    <button className="btn btn-sm">{t('Justificar', 'Excuse')}</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted text-sm">{t('Sin incidencias recientes.', 'No recent incidents.')}</p>
        )}
      </section>
    </div>
  );
}
