import Link from 'next/link';
import { PendingButton } from '@/components/pending-button';
import { Empty, Flash, flashFrom } from '@/components/ui';
import { requireMe } from '@/lib/auth';
import { markAllRead, notificationsFor } from '@/lib/queries';
import { formatChile } from '@/lib/services/time';
import { getSql } from '@/lib/db/postgres';
import { emailIsReal } from '@/lib/messaging';
import { prefsFor } from '@/lib/services/alerts';
import { savePrefsAction } from './actions';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Notificaciones', 'Notifications') };
}

export default async function Notifications({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe();
  const { t, tr, locale } = await getI18n();
  const [items, prefs] = await Promise.all([notificationsFor(me.id), prefsFor(getSql(), me.id)]);
  if (items.some((n) => !n.read_at)) await markAllRead(me.id);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="h1">{t('Notificaciones', 'Notifications')}</h1>
      <Flash {...await flashFrom(searchParams)} />
      {prefs && (
        <form action={savePrefsAction} className="card space-y-3">
          <h2 className="h2">{t('Avisos fuera de la app', 'Alerts outside the app')}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              ['email', prefs.email, t('Correo', 'Email'), t('Todo lo que no hayas leído en la app.', "Everything you haven't read in the app.")],
              ['whatsapp', prefs.whatsapp, 'WhatsApp', t('Solo lo urgente: pagos por vencer, cancelaciones y turnos. Acepto que Naki me escriba a este número.', 'Only what is urgent: payments due, cancellations and jobs. I agree to Naki messaging me on this number.')],
            ] as const).map(([name, on, title, text]) => (
              <label key={name} className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm transition-colors has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                <input type="checkbox" name={name} defaultChecked={on} className="mt-0.5 size-5 shrink-0" />
                <span><b className="block">{title}</b><span className="text-slate-600">{text}</span></span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="label flex-1">{t('Celular', 'Mobile')}<input name="phone" type="tel" className="input min-w-48" maxLength={30} defaultValue={prefs.phone ?? ''} placeholder="+56 9 1234 5678" /></label>
            <PendingButton className="btn w-full sm:w-auto" busy={t('Guardando…', 'Saving…')}>{t('Guardar avisos', 'Save alerts')}</PendingButton>
          </div>
          <p className="text-xs text-slate-500">{emailIsReal() ? t('Los correos se envían de verdad. WhatsApp todavía es simulado: no llega ningún mensaje.', 'Emails are really sent. WhatsApp is still simulated: no message arrives.') : t('Por ahora es una simulación: no llega ningún correo ni WhatsApp.', 'This is a simulation for now: no email or WhatsApp arrives.')}</p>
        </form>
      )}
      {items.length ? (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {items.map((n) => {
            const body = (
              <>
                <p className={`text-sm ${n.read_at ? 'text-slate-600' : 'font-semibold'}`}>{tr(n.text)}</p>
                <p className="text-xs text-slate-400">{formatChile(n.created_at, undefined, locale)}</p>
              </>
            );
            return (
              <li key={n.id} className={n.read_at ? '' : 'bg-brand-50/50'}>
                {n.booking_id ? <Link href={`/app/reservas/${n.booking_id}`} className="block px-4 py-3 hover:bg-slate-50">{body}</Link> : <div className="px-4 py-3">{body}</div>}
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty title={t('No tienes notificaciones', 'You have no notifications')} />
      )}
    </div>
  );
}
