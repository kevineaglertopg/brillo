import Link from 'next/link';
import { formatCLP } from '@/core/pricing';
import { formatChile } from '@/lib/services/time';
import type { BookingListItem } from '@/lib/queries';
import { cleaningLabel } from '@/core/types';
import { StatusBadge } from './ui';
import { getI18n } from '@/lib/i18n/server';

export async function BookingList({ items, perspective }: { items: BookingListItem[]; perspective: 'client' | 'cleaner' | 'staff' }) {
  const { t, tr, locale } = await getI18n();
  return (
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      {items.map((b) => (
        <li key={b.id}>
          <Link href={`/app/reservas/${b.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-slate-50 sm:flex">
            <div className="min-w-0 sm:flex-1">
              <div className="truncate font-semibold">{b.property_name}</div>
              <div className="text-xs text-slate-500">
                {b.code} · {formatChile(b.starts_at, undefined, locale)} · {b.usage === 'home' ? t('Hogar · ', 'Home · ') : b.usage === 'office' ? t('Oficina · ', 'Office · ') : ''}{tr(cleaningLabel(b.cleaning_type as 'turnover' | 'deep', b.usage))} · {b.comuna}
              </div>
            </div>
            <div className="text-right font-semibold tabular-nums sm:order-last sm:w-24">
              {formatCLP(perspective === 'cleaner' ? b.cleaner_pay + b.bonus : b.total)}
            </div>
            <div className="truncate text-xs text-slate-600">
              {perspective === 'client' && (b.cleaner_name ?? '—')}
              {perspective === 'cleaner' && b.client_name}
              {perspective === 'staff' && `${b.client_name} → ${b.cleaner_name ?? '—'}`}
            </div>
            <div className="text-right">
              <StatusBadge status={b.status} paymentPending={b.payment_state === 'pending'} />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
