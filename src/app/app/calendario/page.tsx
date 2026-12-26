import Link from 'next/link';
import { Badge, Empty, Flash, flashFrom } from '@/components/ui';
import { Icon } from '@/components/icon';
import { SubmitButton } from '@/components/submit-button';
import { formatCLP } from '@/core/pricing';
import { devAuth, requireMe } from '@/lib/auth';
import { getI18n } from '@/lib/i18n/server';
import { deps } from '@/lib/server';
import { hostCalendar, type CalendarProperty, type SuggestedTurnover } from '@/lib/services/calendars';
import { chileToUtc, formatChile } from '@/lib/services/time';
import { approveTurnoverAction, connectCalendarAction, disconnectCalendarAction, skipTurnoverAction } from './actions';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Calendario de Airbnb', 'Airbnb calendar') };
}

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function CalendarPage({ searchParams }: { searchParams: SP }) {
  const me = await requireMe('client');
  const { t } = await getI18n();
  const data = await hostCalendar(deps(), me.id);
  const flash = await flashFrom(searchParams);
  const pending = data?.turnovers.filter((x) => x.status === 'suggested') ?? [];
  const booked = data?.turnovers.filter((x) => x.status === 'booked') ?? [];
  const skipped = data?.turnovers.filter((x) => x.status === 'skipped') ?? [];
  const anyConnected = data?.properties.some((p) => p.connected);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="h1">{t('Calendario de Airbnb', 'Airbnb calendar')}</h1>
        <p className="muted mt-1 text-sm">{t('Cuando un huésped se va, te proponemos la limpieza. Prográmala con un clic y págala 3 días antes.', 'When a guest leaves, we suggest the cleaning. Schedule it with one click and pay 3 days before.')}</p>
      </div>
      <Flash {...flash} />
      {!data && <Empty title={t('Muy pronto', 'Coming soon')}>{t('La conexión con tu calendario de Airbnb aún no está activa.', 'The Airbnb calendar connection is not active yet.')}</Empty>}
      {data && !data.properties.length && (
        <Empty title={t('Primero agrega una propiedad de arriendo corto', 'First add a short-term rental property')} href="/app/propiedades" cta={t('Agregar propiedad', 'Add property')} />
      )}
      {anyConnected && (
        <section>
          <h2 className="mb-2 h2">{t('Limpiezas por confirmar', 'Cleanings to confirm')}</h2>
          {pending.length ? <div className="space-y-3">{pending.map((x) => <Suggestion key={x.id} x={x} />)}</div> : <Empty title={t('Estás al día', 'You are all set')}>{t('Te avisaremos cuando Airbnb muestre una nueva reserva.', 'We will let you know when Airbnb shows a new reservation.')}</Empty>}
        </section>
      )}
      {booked.length > 0 && (
        <section>
          <h2 className="mb-2 h2">{t('Ya programadas', 'Already scheduled')}</h2>
          <div className="card divide-y divide-slate-100 py-1">{booked.map((x) => <Scheduled key={x.id} x={x} />)}</div>
        </section>
      )}
      {data && data.properties.length > 0 && (
        <section>
          <h2 className="mb-2 h2">{t('Tus propiedades', 'Your properties')}</h2>
          <div className="grid items-start gap-3 lg:grid-cols-2">{data.properties.map((p) => <Connection key={p.id} p={p} />)}</div>
        </section>
      )}
      {skipped.length > 0 && (
        <details className="card">
          <summary className="cursor-pointer text-sm font-semibold">{t('Descartadas', 'Skipped')} ({skipped.length})</summary>
          <ul className="mt-2 divide-y divide-slate-100">
            {skipped.map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 truncate"><Day x={x} /> · {x.property_name}</span>
                <form action={skipTurnoverAction}><input type="hidden" name="id" value={x.id} /><input type="hidden" name="restore" value="1" /><button className="btn btn-sm">{t('Recuperar', 'Restore')}</button></form>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

async function Day({ x }: { x: SuggestedTurnover }) {
  const { lang } = await getI18n();
  return <>{formatChile(chileToUtc(x.date, '12:00'), { weekday: 'long', day: 'numeric', month: 'long' }, lang === 'en' ? 'en-US' : 'es-CL')}</>;
}

async function Suggestion({ x }: { x: SuggestedTurnover }) {
  const { t } = await getI18n();
  return (
    <article className="card flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0 space-y-1">
        <h3 className="font-semibold first-letter:uppercase"><Day x={x} /></h3>
        <p className="text-sm text-slate-600">{x.property_name}</p>
        <p className="text-xs text-slate-500">{formatCLP(x.total)} ({t(`incluye tarifa Naki de ${formatCLP(x.fee)}`, `includes a ${formatCLP(x.fee)} Naki fee`)}) · {x.duration} h{x.urgent ? ` · ${t('con recargo por urgencia', 'includes urgency surcharge')}` : ''}</p>
        {x.same_day && <Badge className="bg-amber-100 text-amber-800">{t(`Llega otro huésped a las ${x.deadline}`, `Next guest arrives at ${x.deadline}`)}</Badge>}
        {x.already && <p className="text-sm text-amber-800">{t(`Ya tienes la limpieza ${x.already} ese día en esta propiedad.`, `You already have cleaning ${x.already} that day at this property.`)}</p>}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <form action={approveTurnoverAction} className="flex items-end gap-2">
          <input type="hidden" name="id" value={x.id} />
          <label className="label">{t('Inicio', 'Start')}<input type="time" name="time" required defaultValue={x.time} className="input w-36" /></label>
          <SubmitButton>{x.payLater ? t('Programar', 'Schedule') : t('Confirmar y pagar', 'Confirm and pay')}</SubmitButton>
        </form>
        <form action={skipTurnoverAction}><input type="hidden" name="id" value={x.id} /><button className="btn">{t('No la necesito', "I don't need it")}</button></form>
      </div>
    </article>
  );
}

async function Scheduled({ x }: { x: SuggestedTurnover }) {
  const { t } = await getI18n();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
      <div className="min-w-0">
        <p className="first-letter:uppercase"><Day x={x} /> · {x.property_name}</p>
        {x.booking?.otherDate && <p className="text-amber-800">{t('El huésped cambió su salida y la limpieza sigue en otra fecha. Revísala.', 'The guest changed their checkout and the cleaning is still on another date. Please check it.')}</p>}
      </div>
      {x.booking && <Link href={x.booking.unpaid && !x.booking.payLater ? `/app/reservas/${x.booking.id}/pagar` : `/app/reservas/${x.booking.id}`} className="btn btn-sm">{x.booking.unpaid && !x.booking.payLater ? t('Falta pagar', 'Payment due') : t('Ver limpieza', 'See cleaning')} {x.booking.code}</Link>}
    </div>
  );
}

async function Connection({ p }: { p: CalendarProperty }) {
  const { t, tr, lang } = await getI18n();
  const form = (
    <form action={connectCalendarAction} className="space-y-3">
      <input type="hidden" name="propertyId" value={p.id} />
      <label className="label">{p.connected ? t('Cambiar enlace (opcional)', 'Change link (optional)') : t('Enlace del calendario', 'Calendar link')}
        <input name="url" type="url" autoComplete="off" maxLength={500} className="input" placeholder="https://www.airbnb.com/calendar/ical/…" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="label">{t('Salida de huéspedes', 'Guest checkout')}<input name="checkoutTime" type="time" required defaultValue={p.checkout_time} className="input" /></label>
        <label className="label">{t('Llegada de huéspedes', 'Guest check-in')}<input name="checkinTime" type="time" required defaultValue={p.checkin_time} className="input" /></label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary">{p.connected ? t('Guardar', 'Save') : t('Conectar', 'Connect')}</button>
        {!p.connected && devAuth() && <button name="sample" value="1" className="btn">{t('Usar calendario de ejemplo', 'Use sample calendar')}</button>}
      </div>
    </form>
  );
  return (
    <article className="card space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0"><h3 className="truncate font-semibold">{p.name}</h3><p className="text-xs text-slate-500">{p.comuna}</p></div>
        {p.connected && (p.last_error ? <Badge className="bg-red-100 text-red-800">{t('Con problemas', 'Needs attention')}</Badge> : <Badge className="bg-green-100 text-green-800">{t('Conectado', 'Connected')}</Badge>)}
      </div>
      {p.connected ? (
        <>
          {p.last_error && <p className="text-sm text-red-800">{tr(p.last_error)}</p>}
          {p.last_synced_at && <p className="text-xs text-slate-500">{t('Última lectura', 'Last read')}: {formatChile(p.last_synced_at, undefined, lang === 'en' ? 'en-US' : 'es-CL')}</p>}
          <details><summary className="cursor-pointer text-sm font-semibold">{t('Cambiar horarios o enlace', 'Change times or link')}</summary><div className="mt-3">{form}</div></details>
          <form action={disconnectCalendarAction}><input type="hidden" name="propertyId" value={p.id} /><button className="btn btn-sm">{t('Desconectar', 'Disconnect')}</button></form>
        </>
      ) : (
        <>
          <details className="text-sm text-slate-600">
            <summary className="cursor-pointer font-semibold">{t('¿Dónde encuentro el enlace?', 'Where do I find the link?')}</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>{t('Entra a airbnb.com desde un navegador (no aparece en la app).', 'Open airbnb.com in a browser (it is not in the app).')}</li>
              <li>{t('Abre el calendario de este anuncio y su configuración de disponibilidad.', "Open this listing's calendar and its availability settings.")}</li>
              <li>{t('Elige conectar con otro sitio web y copia el enlace de Airbnb que termina en .ics.', 'Choose to connect to another website and copy the Airbnb link that ends in .ics.')}</li>
            </ol>
          </details>
          {form}
          <p className="flex gap-1.5 text-xs text-slate-500"><Icon name="lock" className="size-4" /> {t('Solo leemos las fechas. El enlace no se muestra a los limpiadores.', 'We only read the dates. Cleaners never see the link.')}</p>
        </>
      )}
    </article>
  );
}
