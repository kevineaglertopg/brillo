import Link from 'next/link';
import { Empty } from '@/components/ui';
import { requireMe } from '@/lib/auth';
import { markAllRead, notificationsFor } from '@/lib/queries';
import { formatChile } from '@/lib/services/time';

export const metadata = { title: 'Notificaciones' };

export default async function Notifications() {
  const me = await requireMe();
  const items = await notificationsFor(me.id);
  if (items.some((n) => !n.read_at)) await markAllRead(me.id);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="h1">Notificaciones</h1>
      {items.length ? (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {items.map((n) => {
            const body = (
              <>
                <p className={`text-sm ${n.read_at ? 'text-slate-600' : 'font-semibold'}`}>{n.text}</p>
                <p className="text-xs text-slate-400">{formatChile(n.created_at)}</p>
              </>
            );
            return (
              <li key={n.id} className={n.read_at ? '' : 'bg-brand-50/50'}>
                {n.booking_id ? <Link href={`/app/reservas/${n.booking_id}`} className="block px-4 py-3 hover:bg-slate-50">{body}</Link> : <div className="px-4 py-3">{body}</div>}
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty title="No tienes notificaciones" />
      )}
    </div>
  );
}
