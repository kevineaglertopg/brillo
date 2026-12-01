import Link from 'next/link';
import { Badge, Empty, Flash, flashFrom } from '@/components/ui';
import { formatCLP } from '@/core/pricing';
import { requireMe } from '@/lib/auth';
import { disputeQueue, recentIncidents } from '@/lib/queries';
import { excuseIncidentAction } from './actions';
import { formatChile } from '@/lib/services/time';

export const metadata = { title: 'Casos' };

const REASONS: Record<string, string> = { incomplete: 'Limpieza incompleta', quality: 'Calidad', damage: 'Daños', no_show: 'No se presentó', late: 'Atraso', other: 'Otro' };

export default async function Cases({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe('support', 'admin');
  const [cases, incidents] = await Promise.all([disputeQueue(me.id), recentIncidents(me.id)]);
  return (
    <div className="space-y-4">
      <h1 className="h1">Casos de reembolso</h1>
      <Flash {...await flashFrom(searchParams)} />
      <p className="muted text-sm">Primero los escalados. Mientras un caso está abierto, el pago sigue retenido por el proveedor.</p>
      {cases.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {cases.map((c) => (
            <li key={c.id}>
              <Link href={`/app/reservas/${c.id}`} className="card block hover:border-slate-300">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex-1 font-semibold">{c.property_name}</span>
                  {c.dispute?.escalated ? <Badge className="bg-red-100 text-red-800">Escalado</Badge> : <Badge className="bg-amber-100 text-amber-800">Negociando</Badge>}
                </div>
                <p className="mt-1 text-xs text-slate-500">{c.code} · {c.client_name} → {c.cleaner_name} · {formatChile(c.starts_at)}</p>
                <p className="mt-2 text-sm">{REASONS[c.dispute?.reason] ?? 'Reclamo'}: <span className="text-slate-600">{c.dispute?.detail}</span></p>
                <p className="mt-2 text-sm">Propuesta actual: <b>{c.dispute?.proposal?.refundPct}%</b> ({c.dispute?.proposal?.by === 'client' ? 'cliente' : 'limpiador'}) · total {formatCLP(c.total)}</p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="No hay casos abiertos 🎉" />
      )}

      <section className="space-y-3 pt-4">
        <h2 className="text-lg font-bold">Incidencias de limpiadores</h2>
        <p className="muted text-sm">Cancelaciones con menos de 24 h e inasistencias. No hay multas: solo bajan el índice de cumplimiento. Justifica las de fuerza mayor (por ejemplo, con certificado médico).</p>
        {incidents.length ? (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {incidents.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <div className="min-w-48 flex-1">
                  <b>{i.cleaner_name}</b> · {i.kind === 'late_cancel' ? 'Canceló con menos de 24 h' : 'No se presentó'}
                  {i.booking_id && <> · <Link href={`/app/reservas/${i.booking_id}`} className="underline">{i.booking_code}</Link></>}
                  <div className="text-xs text-slate-500">{formatChile(i.created_at)}{i.excused && ` · Justificada: ${i.note}`}</div>
                </div>
                {i.excused ? (
                  <Badge className="bg-green-100 text-green-800">Justificada</Badge>
                ) : (
                  <form action={excuseIncidentAction} className="flex gap-2">
                    <input type="hidden" name="incidentId" value={i.id} />
                    <input name="note" className="input w-56" placeholder="Motivo (ej. certificado médico)" required minLength={3} maxLength={500} />
                    <button className="btn btn-sm">Justificar</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted text-sm">Sin incidencias recientes.</p>
        )}
      </section>
    </div>
  );
}
