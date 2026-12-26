import Link from 'next/link';
import { ALL_ROOMS, ApartmentArt } from './apartment-art';
import { Icon } from './icon';
import { getI18n } from '@/lib/i18n/server';
import { formatChile } from '@/lib/services/time';
import type { BookingListItem } from '@/lib/queries';

/** Greeting on the home screen, with the next cleaning one tap away. */
export async function HomeHero({ name, next, dark, children }: { name: string; next?: BookingListItem; dark?: boolean; children?: React.ReactNode }) {
  const { t, locale } = await getI18n();
  return (
    <section className={`grid grid-cols-[minmax(0,1fr)_7.5rem] items-center gap-x-2 overflow-hidden rounded-2xl px-4 py-5 sm:grid-cols-[minmax(0,1fr)_17rem] sm:px-7 sm:py-4 ${dark ? 'bg-forest-600 text-white' : 'bg-hero'}`}>
      <div className={`min-w-0 ${children ? 'sm:self-end' : ''}`}>
        <h1 className="h1 leading-tight sm:text-4xl">{t('Hola', 'Hi')}, {name}</h1>
        {next && (
          <Link href={`/app/reservas/${next.id}`} className="group mt-2 block text-sm leading-snug sm:text-base">
            <span className={dark ? 'text-forest-100' : 'text-slate-700'}>{dark ? t('Tu próximo trabajo', 'Your next job') : t('Tu próxima limpieza', 'Your next cleaning')}</span>
            <span className="block font-semibold group-hover:underline">{next.property_name}</span>
            <span className="flex items-center gap-1.5 first-letter:uppercase"><Icon name="calendar" className="size-4" />{formatChile(next.starts_at, { weekday: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }, locale)}</span>
          </Link>
        )}
      </div>
      <ApartmentArt clean={ALL_ROOMS} sizes="(min-width: 640px) 272px, 130px" className={`-mr-1 sm:mr-0 ${children ? 'sm:row-span-2' : ''}`} />
      {children && <div className="col-span-2 mt-4 sm:col-span-1 sm:col-start-1 sm:mt-4 sm:self-start">{children}</div>}
    </section>
  );
}
