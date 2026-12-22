import Link from 'next/link';
import { declineOfferAction } from '@/app/app/trabajos/actions';
import { bookingAction } from '@/app/app/reservas/actions';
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
      <h2 className="h2">{t('Te los ofrecemos primero a ti', 'Offered to you first')}</h2>
      {offers.map((o) => (
        <div key={o.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-white p-3">
          <div className="min-w-48 flex-1">
            <Link href={`/app/reservas/${o.booking_id}`} className="font-semibold underline">{o.comuna} · {o.code}</Link>
            <p className="text-sm text-slate-600">{formatChile(o.starts_at, undefined, locale)} · <b className="tabular-nums">{formatCLP(o.pay)}</b></p>
            <p className="text-xs text-slate-600">{t('Acéptalo antes de las', 'Accept it before')} {formatChile(o.expires_at, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, locale)}</p>
          </div>
          <form action={bookingAction}>
            <input type="hidden" name="bookingId" value={o.booking_id} />
            <input type="hidden" name="type" value="accept" />
            <button className="btn-primary">{t('Aceptar', 'Accept')}</button>
          </form>
          <form action={declineOfferAction}>
            <input type="hidden" name="id" value={o.id} />
            <button className="btn">{t('No puedo', "I can't")}</button>
          </form>
        </div>
      ))}
    </section>
  );
}
