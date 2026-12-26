'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireMe } from '@/lib/auth';
import { act, deps, userMessage, withParam } from '@/lib/server';
import {
  authorizePayment,
  createBooking,
  performAction,
  postDisputeMessage,
  postMessage,
  setTaskDone,
  type UserAction,
} from '@/lib/services/bookings';
import { reportIncident } from '@/lib/services/safety';
import { track } from '@/lib/analytics';

const page = (id: string) => `/app/reservas/${id}`;
const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const int = (f: FormData, k: string) => (f.get(k) == null || f.get(k) === '' ? undefined : Number(f.get(k)));

export async function createBookingAction(formData: FormData) {
  const me = await requireMe('client');
  let id: string | null = null;
  let payLater = false;
  let error: string | null = null;
  try {
    const b = await createBooking(deps(), me.id, {
      propertyId: str(formData, 'propertyId'),
      date: str(formData, 'date'),
      time: str(formData, 'time'),
      deadline: str(formData, 'deadline') || undefined,
      type: str(formData, 'type') as 'turnover' | 'deep',
      extras: formData.getAll('extras').map(String) as never,
      equipmentBy: (str(formData, 'equipmentBy') || undefined) as 'client' | 'cleaner' | undefined,
      mode: (str(formData, 'mode') || 'market') as 'market' | 'direct' | 'byoc',
      cleanerId: str(formData, 'cleanerId') || undefined,
      recurrence: 'none',
      notes: str(formData, 'notes'),
    });
    id = b.id;
    payLater = b.payLater;
    await track('booking_created', { path: '/app/reservas/nueva', userId: me.id });
  } catch (e) {
    error = userMessage(e);
  }
  if (error) redirect(`/app/reservas/nueva?error=${encodeURIComponent(error)}`);
  if (payLater) redirect(`${page(id!)}?ok=${encodeURIComponent('Limpieza programada. Todavía no se cobra nada.')}`);
  redirect(`${page(id!)}/pagar`);
}

/** Mock provider checkout (development / demo). Mercado Pago uses /api/payments/authorize. */
export async function payMockAction(formData: FormData) {
  const me = await requireMe('client');
  const id = str(formData, 'bookingId');
  await act(() => authorizePayment(deps(), me.id, id), page(id), 'Pago retenido en garantía. Ya estamos buscando limpiador.');
}

/** Host chooses to pay by bank transfer: the booking waits until an admin confirms the money arrived. */
export async function payTransferAction(formData: FormData) {
  const me = await requireMe('client');
  const id = str(formData, 'bookingId');
  await act(() => authorizePayment(deps(), me.id, id, undefined, 'transfer'), page(id), 'Te mostramos los datos para transferir. Publicaremos la reserva apenas confirmemos el pago.');
}

export async function bookingAction(formData: FormData) {
  const me = await requireMe();
  const id = str(formData, 'bookingId');
  const type = str(formData, 'type') as UserAction['type'];
  const action = {
    type,
    rating: int(formData, 'rating'),
    comment: str(formData, 'comment') || undefined,
    tip: int(formData, 'tip'),
    reason: str(formData, 'reason') || undefined,
    detail: str(formData, 'detail') || undefined,
    refundPct: int(formData, 'refundPct'),
    message: str(formData, 'message') || undefined,
    note: str(formData, 'note') || undefined,
  } as Record<string, unknown>;
  for (const k of Object.keys(action)) if (action[k] === undefined) delete action[k];
  const OK: Partial<Record<UserAction['type'], string>> = {
    accept: '¡Trabajo aceptado! Ya está en tu agenda.',
    check_in: 'Check-in registrado. ¡Éxito con la limpieza!',
    submit: 'Enviado. El cliente tiene 24 h para revisar.',
    approve: '¡Gracias! El pago fue liberado.',
    open_dispute: 'Reportamos el problema. El pago sigue retenido.',
    cancel: 'Reserva cancelada.',
    decline: 'Solicitud rechazada; la publicamos para otros limpiadores.',
    propose: 'Propuesta enviada a la otra parte.',
    accept_proposal: 'Acuerdo cerrado y pago liquidado.',
    withdraw_dispute: 'Reclamo retirado y pago liberado.',
    escalate: 'Caso enviado a Soporte. El pago sigue retenido.',
    resolve: 'Caso resuelto y pago liquidado. Ambas partes fueron notificadas.',
    reassign: 'Reserva reasignada con bono de urgencia.',
    report_no_show: 'Lamentamos lo ocurrido. Ya buscamos otro limpiador con prioridad; tu pago sigue retenido.',
  };
  if (me.role === 'cleaner' && type === 'cancel') OK.cancel = 'Avisamos al cliente y buscamos un reemplazo.';
  // a job the cleaner no longer has may not be visible to them
  const leaves = me.role === 'cleaner' && (type === 'cancel' || type === 'decline');
  await act(() => performAction(deps(), me.id, id, action as UserAction), leaves ? '/app/reservas' : page(id), OK[type] ?? 'Listo');
}

export async function toggleTaskAction(formData: FormData) {
  const me = await requireMe('cleaner');
  const id = str(formData, 'bookingId');
  // no message when it works: the tick is the answer, and the page must not jump on every task
  let error: string | null = null;
  try {
    await setTaskDone(deps(), me.id, id, str(formData, 'taskId'), str(formData, 'done') === '1');
  } catch (e) {
    error = userMessage(e);
  }
  if (error) redirect(withParam(page(id) + '#checklist', 'error', error));
  revalidatePath(page(id));
}

export async function messageAction(formData: FormData) {
  const me = await requireMe();
  const id = str(formData, 'bookingId');
  let masked = false;
  await act(
    async () => ({ masked } = await postMessage(deps(), me.id, id, str(formData, 'body'))),
    page(id) + '#chat',
    () => (masked ? 'Mensaje enviado. Ocultamos un dato de contacto: coordina por aquí para que la garantía te proteja.' : 'Mensaje enviado'),
  );
}

export async function disputeMessageAction(formData: FormData) {
  const me = await requireMe();
  const id = str(formData, 'bookingId');
  await act(() => postDisputeMessage(deps(), me.id, id, str(formData, 'body')), page(id) + '#caso', 'Mensaje agregado al caso');
}

export async function reportIncidentAction(formData: FormData) {
  const me = await requireMe();
  const id = str(formData, 'bookingId');
  await act(
    () => reportIncident(deps(), me.id, id, { kind: str(formData, 'kind'), detail: str(formData, 'detail') }),
    page(id),
    'Reporte enviado. Soporte lo revisará con prioridad y te contactará.',
  );
}
