import Link from 'next/link';
import { Badge, Empty } from '@/components/ui';
import { formatCLP } from '@/core/pricing';
import { requireMe } from '@/lib/auth';
import { disputeQueue } from '@/lib/queries';
import { formatChile } from '@/lib/services/time';

export const metadata = { title: 'Casos' };

const REASONS: Record<string, string> = { incomplete: 'Limpieza incompleta', quality: 'Calidad', damage: 'Daños', no_show: 'No se presentó', late: 'Atraso', other: 'Otro' };

export default async function Cases() {
  const me = await requireMe('support', 'admin');
  const cases = await disputeQueue(me.id);
  return (
    <div className="space-y-4">
      <h1 className="h1">Casos de reembolso</h1>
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
    </div>
  );
}
