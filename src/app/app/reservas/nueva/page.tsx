import { Empty, Flash, flashFrom } from '@/components/ui';
import { requireMe } from '@/lib/auth';
import { clientPerks, myProperties, verifiedCleaners } from '@/lib/queries';
import { createBookingAction } from '../actions';
import { BookingForm } from './booking-form';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Nueva limpieza', 'New cleaning') };
}

export default async function NewBooking({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe('client');
  const sp = await searchParams;
  const { t } = await getI18n();
  const [props, cleaners, perks] = await Promise.all([myProperties(me.id), verifiedCleaners(me.id), clientPerks(me.id)]);
  const day = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date(Date.now() + n * 864e5));
  return (
    <div className="space-y-5">
      <h1 className="h1">{t('Programar una limpieza', 'Schedule a cleaning')}</h1>
      <Flash {...await flashFrom(Promise.resolve(sp))} />
      {props.length ? (
        <BookingForm properties={props} cleaners={cleaners} defaultDate={day(1)} minDate={day(0)} maxDate={day(120)} initialProperty={sp.propiedad} action={createBookingAction} fixedCleanerId={perks.fixedCleanerId ?? undefined} payDaysBefore={perks.settings.authorizeDaysBefore} byocFeePct={Math.round(perks.settings.byocFeePct * 100)} />
      ) : (
        <Empty title={t('Primero agrega una propiedad', 'First add a property')} href="/app/propiedades" cta={t('Agregar propiedad', 'Add property')}>{t('Necesitamos su tamaño para calcular el precio exacto.', 'We need its size to calculate the exact price.')}</Empty>
      )}
    </div>
  );
}
