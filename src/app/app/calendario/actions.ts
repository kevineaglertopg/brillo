'use server';

import { redirect } from 'next/navigation';
import { devAuth, requireMe } from '@/lib/auth';
import { act, deps, userMessage } from '@/lib/server';
import { DEMO_CALENDAR_URL, approveTurnover, connectCalendar, disconnectCalendar, skipTurnover } from '@/lib/services/calendars';

const PAGE = '/app/calendario';
const field = (f: FormData, k: string) => String(f.get(k) ?? '');

export async function connectCalendarAction(formData: FormData) {
  const me = await requireMe('client');
  const demoCalendar = devAuth();
  await act(
    () =>
      connectCalendar({ ...deps(), demoCalendar }, me.id, {
        propertyId: field(formData, 'propertyId'),
        url: demoCalendar && formData.has('sample') ? DEMO_CALENDAR_URL : field(formData, 'url'),
        checkoutTime: field(formData, 'checkoutTime'),
        checkinTime: field(formData, 'checkinTime'),
      }),
    PAGE,
    'Calendario conectado',
  );
}

export async function disconnectCalendarAction(formData: FormData) {
  const me = await requireMe('client');
  await act(() => disconnectCalendar(deps(), me.id, field(formData, 'propertyId')), PAGE, 'Calendario desconectado');
}

export async function skipTurnoverAction(formData: FormData) {
  const me = await requireMe('client');
  const skip = !formData.has('restore');
  await act(() => skipTurnover(deps(), me.id, field(formData, 'id'), skip), PAGE, skip ? 'Sugerencia descartada' : 'Sugerencia recuperada');
}

/** Create the booking. Close dates go straight to payment; the rest stay scheduled and are paid later. */
export async function approveTurnoverAction(formData: FormData) {
  const me = await requireMe('client');
  let target: string;
  try {
    const b = await approveTurnover(deps(), me.id, field(formData, 'id'), field(formData, 'time'));
    target = b.payLater ? `${PAGE}?ok=${encodeURIComponent('Limpieza programada. Todavía no se cobra nada.')}` : `/app/reservas/${b.id}/pagar`;
  } catch (e) {
    target = `${PAGE}?error=${encodeURIComponent(userMessage(e))}`;
  }
  redirect(target);
}
