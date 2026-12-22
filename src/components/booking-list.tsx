import Link from 'next/link';
import { formatCLP } from '@/core/pricing';
import { formatChile } from '@/lib/services/time';
import { platformSettings, type BookingListItem } from '@/lib/queries';
import { isPayLater } from '@/core/pay-later';
import { cleaningLabel } from '@/core/types';
import { StatusBadge } from './ui';
import { getI18n } from '@/lib/i18n/server';

export async function BookingList({ items, perspective }: { items: BookingListItem[]; perspective: 'client' | 'cleaner' | 'staff' }) {
  const { t, tr, locale } = await getI18n();
  const settings = await platformSettings();
  const now = new Date();
  return (
    <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
      {items.map((b) => {
        const person = perspective === 'cleaner' ? b.client_name : perspective === 'client' ? b.cleaner_name : `${b.client_name}, ${b.cleaner_name ?? t('sin limpiador', 'no cleaner')}`;
        const usage = b.usage === 'home' ? t('Hogar', 'Home') : b.usage === 'office' ? t('Oficina', 'Office') : null;
        return (
          <li key={b.id}>
            <Link href={`/app/reservas/${b.id}`} className="flex items-center gap-3 px-3 py-3 transition-colors hover:bg-brand-50 sm:gap-4 sm:px-4">
              <DateTile at={b.starts_at} locale={locale} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{b.property_name}</div>
                <div className="truncate text-sm text-slate-600">
                  {formatChile(b.starts_at, { hour: '2-digit', minute: '2-digit' }, locale)}, {tr(cleaningLabel(b.cleaning_type as 'turnover' | 'deep', b.usage))}{usage && ` (${usage})`}
                </div>
                <div className="truncate text-xs text-slate-500">
                  <span className="tabular-nums">{b.code}</span> {t('en', 'in')} {b.comuna}{person && <span className="hidden sm:inline">, {person}</span>}
                </div>
                <div className="mt-1.5 sm:hidden"><StatusBadge status={b.status} paymentPending={b.payment_state === 'pending'} payLater={isPayLater(b.starts_at, now, settings)} /></div>
              </div>
              <div className="flex shrink-0 items-center gap-4 self-start sm:self-auto">
                <span className="text-right font-display text-lg font-bold tabular-nums sm:order-last sm:w-24">{formatCLP(perspective === 'cleaner' ? b.cleaner_pay + b.bonus : b.total)}</span>
                <span className="hidden sm:block"><StatusBadge status={b.status} paymentPending={b.payment_state === 'pending'} payLater={isPayLater(b.starts_at, now, settings)} /></span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Calendar leaf with the day of the cleaning (Chile time). */
export function DateTile({ at, locale }: { at: Date | string; locale: string }) {
  const part = (o: Intl.DateTimeFormatOptions) => formatChile(at, o, locale).replace('.', '');
  return (
    <div className="grid w-13 shrink-0 justify-items-center rounded-lg bg-brand-50 py-1.5 leading-none text-brand-700">
      <span className="text-xs font-medium">{part({ weekday: 'short' })}</span>
      <span className="my-0.5 font-display text-2xl font-bold leading-none">{part({ day: 'numeric' })}</span>
      <span className="text-xs font-medium">{part({ month: 'short' })}</span>
    </div>
  );
}
