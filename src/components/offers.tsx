import Link from 'next/link';
import { declineOfferAction } from '@/app/app/trabajos/actions';
import { bookingAction } from '@/app/app/reservas/actions';
import { PendingButton } from '@/components/pending-button';
import { formatCLP } from '@/core/pricing';
import { getSql } from '@/lib/db/postgres';
import { getI18n } from '@/lib/i18n/server';
import { myOffers } from '@/lib/services/replacements';
import { formatChile } from '@/lib/services/time';

/** Jobs another cleaner left, offered to this person before anyone else is told. */
export async function Offers({ cleanerId }: { cleanerId: string }) {
  const { t, locale } = await getI18n();
  const offers = await myOffers(getSql(), cleanerId);
  if (!offers.length) return null;
  return (
    <section className="space-y-3 rounded-xl bg-hold p-4 sm:p-5">
      <h2 className="h2">{offers.length === 1 ? t('Un turno para ti primero', 'A job for you first') : t('Turnos para ti primero', 'Jobs for you first')}</h2>
      {offers.map((o) => (
        <div key={o.id} className="grid gap-3 rounded-xl bg-white p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div>
            <div className="flex items-baseline justify-between gap-3 sm:justify-start">
              <Link href={`/app/reservas/${o.booking_id}`} className="font-display text-lg font-bold underline decoration-slate-300 decoration-2 underline-offset-3 hover:decoration-ink">{o.comuna}</Link>
              <b className="font-display text-xl tabular-nums">{formatCLP(o.pay)}</b>
            </div>
            <p className="text-sm text-slate-600">{formatChile(o.starts_at, undefined, locale)} · {o.code}</p>
            <p className="mt-1 text-sm font-semibold">{t('Reservado para ti hasta las', 'Saved for you until')} {formatChile(o.expires_at, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, locale)}</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <form action={declineOfferAction}>
              <input type="hidden" name="id" value={o.id} />
              <PendingButton className="btn w-full">{t('No puedo', "I can't")}</PendingButton>
            </form>
            <form action={bookingAction}>
              <input type="hidden" name="bookingId" value={o.booking_id} />
              <input type="hidden" name="type" value="accept" />
              <PendingButton className="btn-primary w-full">{t('Aceptar', 'Accept')}</PendingButton>
            </form>
          </div>
        </div>
      ))}
    </section>
  );
}
