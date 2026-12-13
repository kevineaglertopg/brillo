import Link from 'next/link';
import { Badge, Empty, Flash, flashFrom } from '@/components/ui';
import { formatCLP } from '@/core/pricing';
import { requireMe } from '@/lib/auth';
import { disputeQueue, recentIncidents } from '@/lib/queries';
import { excuseIncidentAction } from './actions';
import { formatChile } from '@/lib/services/time';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Casos', 'Cases') };
}

const REASONS: Record<string, [string, string]> = { incomplete: ['Limpieza incompleta', 'Incomplete cleaning'], quality: ['Calidad', 'Quality'], damage: ['Daños', 'Damage'], no_show: ['No se presentó', 'No-show'], late: ['Atraso', 'Late'], other: ['Otro', 'Other'] };

export default async function Cases({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe('support', 'admin');
  const { t, locale } = await getI18n();
  const fmt = (x: Date | string) => formatChile(x, undefined, locale);
  const [cases, incidents] = await Promise.all([disputeQueue(me.id), recentIncidents(me.id)]);
  return (
    <div className="space-y-4">
      <h1 className="h1">{t('Casos de reembolso', 'Refund cases')}</h1>
      <Flash {...await flashFrom(searchParams)} />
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
