import { Empty, Flash, flashFrom } from '@/components/ui';
import { requireMe } from '@/lib/auth';
import { clientPerks, myProperties, verifiedCleaners } from '@/lib/queries';
import { createBookingAction } from '../actions';
import { BookingForm } from './booking-form';

export const metadata = { title: 'Nueva limpieza' };

export default async function NewBooking({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe('client');
  const sp = await searchParams;
  const [props, cleaners, perks] = await Promise.all([myProperties(me.id), verifiedCleaners(me.id), clientPerks(me.id)]);
  const tomorrow = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date(Date.now() + 864e5));
  return (
    <div className="space-y-5">
      <h1 className="h1">Programar una limpieza</h1>
      <Flash {...await flashFrom(Promise.resolve(sp))} />
      {props.length ? (
        <BookingForm properties={props} cleaners={cleaners} defaultDate={tomorrow} initialProperty={sp.propiedad} action={createBookingAction} fixedCleanerId={perks.fixedCleanerId ?? undefined} />
      ) : (
        <Empty title="Primero agrega una propiedad" href="/app/propiedades" cta="Agregar propiedad">Necesitamos su tamaño para calcular el precio exacto.</Empty>
      )}
    </div>
  );
}
