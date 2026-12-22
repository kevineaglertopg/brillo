'use server';

import { requireMe } from '@/lib/auth';
import { getLang } from '@/lib/i18n/server';
import { act, deps } from '@/lib/server';
import { answerTicket, askSupport, closeMyTicket } from '@/lib/services/helpdesk';

const PAGE = '/app/ayuda';

export async function askAction(formData: FormData) {
  const me = await requireMe('client', 'cleaner');
  const lang = await getLang();
  await act(() => askSupport(deps(), me.id, String(formData.get('body') ?? ''), lang), PAGE, 'Mensaje enviado');
}

export async function closeAction() {
  const me = await requireMe('client', 'cleaner');
  await act(() => closeMyTicket(deps(), me.id), PAGE, 'Conversación cerrada');
}

export async function answerAction(formData: FormData) {
  const me = await requireMe('support', 'admin');
  const close = formData.get('close') === '1';
  await act(() => answerTicket(deps(), me.id, String(formData.get('id') ?? ''), String(formData.get('body') ?? ''), close), PAGE, close ? 'Conversación cerrada' : 'Respuesta enviada');
}
