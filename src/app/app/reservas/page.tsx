import Link from 'next/link';
import { BookingList } from '@/components/booking-list';
import { Empty } from '@/components/ui';
import { requireMe } from '@/lib/auth';
import { myBookings } from '@/lib/queries';

export const metadata = { title: 'Reservas' };

const TABS = [
  ['activas', 'Activas', ['open', 'requested', 'accepted', 'in_progress', 'submitted', 'disputed']],
  ['completadas', 'Completadas', ['completed']],
  ['canceladas', 'Canceladas', ['cancelled', 'refunded']],
] as const;

export default async function Bookings({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireMe();
  const { tab = 'activas' } = await searchParams;
  const all = await myBookings(me.id, me.role);
  const current = TABS.find((t) => t[0] === tab) ?? TABS[0];
  const items = all.filter((b) => (current[2] as readonly string[]).includes(b.status));
  const perspective = me.role === 'client' ? 'client' : me.role === 'cleaner' ? 'cleaner' : 'staff';
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">{me.role === 'cleaner' ? 'Mi agenda' : 'Reservas'}</h1>
        {me.role === 'client' && <Link href="/app/reservas/nueva" className="btn-primary">+ Nueva limpieza</Link>}
      </div>
      <div className="flex gap-2 overflow-x-auto">
        {TABS.map(([k, label, states]) => (
          <Link key={k} href={`?tab=${k}`} aria-current={k === current[0] ? 'page' : undefined} className="whitespace-nowrap rounded-full border border-slate-200 bg-white px-4 py-1.5 text-sm font-semibold aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-white">
            {label} <span className="opacity-60">{all.filter((b) => (states as readonly string[]).includes(b.status)).length}</span>
          </Link>
        ))}
      </div>
      {items.length ? <BookingList items={current[0] === 'activas' ? [...items].reverse() : items} perspective={perspective} /> : <Empty title="Nada por aquí" />}
    </div>
  );
}
