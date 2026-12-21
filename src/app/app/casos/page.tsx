import Link from 'next/link';
import { Badge, Empty, Flash, flashFrom } from '@/components/ui';
import { formatCLP } from '@/core/pricing';
import { requireMe } from '@/lib/auth';
import { disputeQueue, openIncidentReports, recentIncidents } from '@/lib/queries';
import { closeIncidentReportAction, excuseIncidentAction } from './actions';
import { INCIDENT_KINDS, INCIDENT_KINDS_EN, type IncidentKind } from '@/lib/services/safety';
import { formatChile } from '@/lib/services/time';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Casos', 'Cases') };
}

const REASONS: Record<string, [string, string]> = { incomplete: ['Limpieza incompleta', 'Incomplete cleaning'], quality: ['Calidad', 'Quality'], damage: ['Daños', 'Damage'], missing_item: ['🚨 Objeto faltante', '🚨 Missing item'], no_show: ['No se presentó', 'No-show'], late: ['Atraso', 'Late'], other: ['Otro', 'Other'] };

export default async function Cases({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe('support', 'admin');
  const { t, locale } = await getI18n();
  const fmt = (x: Date | string) => formatChile(x, undefined, locale);
  const [cases, incidents, reports] = await Promise.all([disputeQueue(me.id), recentIncidents(me.id), openIncidentReports(me.id)]);
  return (
    <div className="space-y-4">
      <h1 className="h1">{t('Casos', 'Cases')}</h1>
      <Flash {...await flashFrom(searchParams)} />
      {reports.length > 0 && (
        <section className="card border-red-300">
          <h2 className="font-semibold text-red-800">{t('Reportes de seguridad abiertos', 'Open safety reports')} ({reports.length})</h2>
          <p className="muted mt-1 text-xs">{t('Objetos faltantes y problemas de seguridad primero. No suspendas a nadie solo por un reporte: revisa la hora de check-in, las fotos del antes y el después, el checklist y el chat, y habla con ambas partes. Si confirmas una falta grave, suspende la cuenta desde Administración.', "Missing items and safety problems first. Don't suspend anyone on a report alone: check the check-in time, the before and after photos, the checklist and the chat, and talk to both sides. If you confirm a serious breach, suspend the account from Admin.")}</p>
          <ul className="mt-3 space-y-2">
            {reports.map((r) => (
              <li key={r.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className={['missing_item', 'safety'].includes(r.kind) ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}>{t(INCIDENT_KINDS[r.kind as IncidentKind], INCIDENT_KINDS_EN[r.kind as IncidentKind])}</Badge>
                  <Link href={`/app/reservas/${r.booking_id}`} className="font-semibold underline">{r.booking_code}</Link>
                  <span className="text-xs text-slate-500">{t('reporta', 'reported by')} {r.reporter_name} ({r.reporter_role === 'client' ? t('cliente', 'client') : t('limpiador', 'cleaner')}) · {r.client_name} → {r.cleaner_name ?? '—'} · {fmt(r.created_at)}</span>
                </div>
                <p className="mt-1 text-slate-700">{r.detail}</p>
                <form action={closeIncidentReportAction} className="mt-2 flex flex-wrap gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <input name="resolution" className="input min-w-48 flex-1" placeholder={t('Cómo se resolvió (se le envía a quien reportó)', 'How it was resolved (sent to the reporter)')} required minLength={5} maxLength={2000} />
                  <button className="btn btn-sm">{t('Cerrar reporte', 'Close report')}</button>
                </form>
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
        <h2 className="text-lg font-bold">{t('Incidencias de limpiadores', 'Cleaner incidents')}</h2>
        <p className="muted text-sm">{t('Cancelaciones con menos de 24 h e inasistencias. No hay multas: solo bajan el índice de cumplimiento. Justifica las de fuerza mayor (por ejemplo, con certificado médico).', 'Cancellations with less than 24 h notice and no-shows. There are no fines: they only lower the reliability score. Excuse emergencies (for example, with a medical certificate).')}</p>
        {incidents.length ? (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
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
                  <form action={excuseIncidentAction} className="flex gap-2">
                    <input type="hidden" name="incidentId" value={i.id} />
                    <input name="note" className="input w-56" placeholder={t('Motivo (ej. certificado médico)', 'Reason (e.g. medical certificate)')} required minLength={3} maxLength={500} />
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
