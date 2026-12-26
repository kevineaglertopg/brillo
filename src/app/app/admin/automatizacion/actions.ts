'use server';

import { DomainError } from '@/core';
import { devAuth, requireMe } from '@/lib/auth';
import { act, deps } from '@/lib/server';
import { automationTick } from '@/lib/services/automation';
import { loadAutomationSample } from '@/lib/services/automation-demo';
import { approvePayouts, resolveTransfer } from '@/lib/services/payouts';
import { saveAccountant, sendReportNow } from '@/lib/services/tax';

const PAGE = '/app/admin/automatizacion';
const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

export async function approvePayoutsAction(formData: FormData) {
  const me = await requireMe('admin');
  const ids = formData.getAll('ops').flatMap((v) => String(v).split(',')).filter(isId);
  await act(async () => {
    const r = await approvePayouts(deps(), me.id, ids);
    // the good ones are already paid; this only makes the rejected ones impossible to miss
    if (r.failed) throw new DomainError(r.paid ? 'El banco rechazó uno o más pagos y volvieron a la lista. El resto sí se envió.' : 'El banco rechazó los pagos y volvieron a la lista.', 'invalid_state');
  }, PAGE, 'Pagos enviados y limpiadores notificados');
}

export async function resolveTransferAction(formData: FormData) {
  const me = await requireMe('admin');
  const id = String(formData.get('id') ?? '');
  await act(async () => {
    if (!isId(id)) throw new DomainError('Esa transferencia ya está resuelta', 'invalid_state');
    await resolveTransfer(deps(), me.id, id, formData.get('arrived') === '1');
  }, PAGE, 'Transferencia revisada');
}

export async function saveAccountantAction(formData: FormData) {
  const me = await requireMe('admin');
  await act(() => saveAccountant(deps(), me.id, String(formData.get('email') ?? '')), PAGE, 'Correo del contador guardado');
}

export async function sendReportAction() {
  const me = await requireMe('admin');
  await act(async () => {
    await sendReportNow(deps(), me.id);
    await automationTick(deps());
  }, PAGE, 'Resumen enviado');
}

export async function runNowAction() {
  await requireMe('admin');
  await act(() => automationTick(deps()), PAGE, 'Automatización ejecutada');
}

export async function loadSampleAction() {
  await requireMe('admin');
  await act(async () => {
    if (!devAuth()) throw new DomainError('Modo demo desactivado', 'forbidden');
    await loadAutomationSample(deps());
  }, PAGE, 'Datos de ejemplo cargados');
}
