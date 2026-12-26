import Link from 'next/link';
import { Icon } from './icon';
import { ALL_ROOMS, ApartmentArt, cleanRooms } from './apartment-art';
import { StatusBadge } from './ui';
import type { BookingStatus } from '@/core/types';
import { getI18n } from '@/lib/i18n/server';

const STEPS: [string, string, BookingStatus[]][] = [
  ['Pagada', 'Paid', ['open', 'requested', 'accepted', 'in_progress', 'submitted', 'disputed', 'completed']],
  ['Confirmada', 'Confirmed', ['accepted', 'in_progress', 'submitted', 'disputed', 'completed']],
  ['En curso', 'In progress', ['in_progress', 'submitted', 'disputed', 'completed']],
  ['Revisión', 'Review', ['submitted', 'disputed', 'completed']],
  ['Pago liberado', 'Paid out', ['completed']],
];

/** Top of a booking: the apartment gets clean as the real checklist is ticked, above the steps of the payment. */
export async function BookingHero({ status, title, when, unpaid, payLater, tasks }: {
  status: BookingStatus; title: string; when: React.ReactNode; unpaid: boolean; payLater: boolean; tasks: { zone: string; done: boolean }[];
}) {
  const { t } = await getI18n();
  const off = status === 'cancelled' || status === 'refunded';
  const paid = status === 'completed';
  const tone = off ? 'bg-slate-200' : paid ? 'bg-forest-600 text-white' : 'bg-hero';
  const clean = paid || status === 'submitted' ? ALL_ROOMS : cleanRooms(tasks);
  const reached = STEPS.filter(([, , states]) => !unpaid && states.includes(status)).length;
  return (
    <section className={`overflow-hidden rounded-2xl ${tone}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-x-2 px-4 pt-4 sm:grid-cols-[minmax(0,1fr)_15rem] sm:gap-x-6 sm:px-6 sm:pt-5">
        <div className="min-w-0 pb-4">
          <Link href="/app/reservas" className="-ml-1 inline-flex min-h-9 items-center gap-1 text-sm font-medium hover:underline"><Icon name="back" className="size-4" />{t('Reservas', 'Bookings')}</Link>
          <h1 className="h1 mt-1 text-2xl leading-tight sm:text-4xl">{title}</h1>
          <p className={`mb-3 mt-1.5 text-sm ${paid ? 'text-forest-100' : ''}`}>{when}</p>
          <span className={paid ? '*:bg-white *:text-forest-600' : ''}><StatusBadge status={status} paymentPending={unpaid} payLater={payLater} /></span>
        </div>
        <ApartmentArt clean={clean} sizes="(min-width: 640px) 240px, 130px" className={`-mr-1 mt-1 self-center sm:mr-0 sm:-mt-1 ${off ? 'opacity-50 grayscale' : ''}`} />
      </div>
      {!off && (
        <ol className={`grid grid-cols-5 gap-1 px-4 pb-4 text-[11px] font-semibold leading-tight sm:px-6 sm:pb-5 sm:text-sm ${paid ? 'text-white' : 'text-slate-600'}`}>
          {STEPS.map(([es, en], i) => {
            const on = i < reached;
            return (
              <li key={es} aria-current={i === reached - 1 ? 'step' : undefined} className={on && !paid ? 'text-ink' : ''}>
                <div className={`mb-1.5 h-2.5 overflow-hidden rounded-sm ${paid ? 'bg-white/20' : 'bg-white/70'}`}>
                  {on && <div className={`step-fill h-full ${paid ? 'bg-lamp' : 'bg-hold'}`} style={{ '--i': i } as React.CSSProperties} />}
                </div>
                {/* very narrow phones only have room for the name of the current step */}
                <span className={i === reached - 1 ? `max-[374px]:flex max-[374px]:whitespace-nowrap ${i > 2 ? 'max-[374px]:justify-end' : ''}` : 'max-[374px]:sr-only'}>{t(es, en)}</span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
