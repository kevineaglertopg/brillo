import Link from 'next/link';
import { BookingList } from '@/components/booking-list';
import { Icon } from '@/components/icon';
import { Empty, Flash, flashFrom } from '@/components/ui';
import { requireMe } from '@/lib/auth';
import { myBookings } from '@/lib/queries';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Reservas', 'Bookings') };
}

const TABS = [
  ['activas', 'Activas', 'Active', ['open', 'requested', 'accepted', 'in_progress', 'submitted', 'disputed']],
  ['completadas', 'Completadas', 'Completed', ['completed']],
  ['canceladas', 'Canceladas', 'Cancelled', ['cancelled', 'refunded']],
] as const;

export default async function Bookings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe();
  const { t } = await getI18n();
  const { tab = 'activas' } = await searchParams;
  const all = await myBookings(me.id, me.role);
  const current = TABS.find((t) => t[0] === tab) ?? TABS[0];
  const items = all.filter((b) => (current[3] as readonly string[]).includes(b.status));
  const perspective = me.role === 'client' ? 'client' : me.role === 'cleaner' ? 'cleaner' : 'staff';
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">{me.role === 'cleaner' ? t('Mi agenda', 'My schedule') : t('Reservas', 'Bookings')}</h1>
        {me.role === 'client' && <Link href="/app/reservas/nueva" className="btn-primary"><Icon name="plus" />{t('Nueva limpieza', 'New cleaning')}</Link>}
      </div>
      <Flash {...await flashFrom(searchParams)} />
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {TABS.map(([k, es, en, states]) => (
          <Link key={k} href={`?tab=${k}`} aria-current={k === current[0] ? 'page' : undefined} className="whitespace-nowrap rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold transition-colors aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-white">
            {t(es, en)} <span className="opacity-60">{all.filter((b) => (states as readonly string[]).includes(b.status)).length}</span>
          </Link>
        ))}
      </div>
      {items.length ? <BookingList items={current[0] === 'activas' ? [...items].reverse() : items} perspective={perspective} /> : <Empty title={t('Nada por aquí', 'Nothing here')} />}
    </div>
  );
}
