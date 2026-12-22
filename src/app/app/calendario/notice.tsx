import Link from 'next/link';
import { deps } from '@/lib/server';
import { hostCalendar } from '@/lib/services/calendars';
import { getI18n } from '@/lib/i18n/server';

/** Home page: how many checkouts are waiting for the host's OK. Nothing if there are none. */
export async function CalendarNotice({ userId }: { userId: string }) {
  const { t } = await getI18n();
  const data = await hostCalendar(deps(), userId);
  const pending = data?.turnovers.filter((x) => x.status === 'suggested' && !x.already).length ?? 0;
  if (!pending) return null;
  return (
    <div className="card flex flex-wrap items-center justify-between gap-3 border-brand-600">
      <div>
        <p className="font-semibold">{pending === 1 ? t('1 salida de huésped sin limpieza', '1 guest checkout without a cleaning') : t(`${pending} salidas de huéspedes sin limpieza`, `${pending} guest checkouts without a cleaning`)}</p>
        <p className="muted text-sm">{t('Vienen de tu calendario de Airbnb.', 'They come from your Airbnb calendar.')}</p>
      </div>
      <Link href="/app/calendario" className="btn-primary">{t('Revisar', 'Review')}</Link>
    </div>
  );
}
