'use server';

import { requireMe } from '@/lib/auth';
import { getSql } from '@/lib/db/postgres';
import { asService } from '@/lib/db/sql';
import { act, deps } from '@/lib/server';
import { confirmTransfer, markPayoutsPaid, markRefundsDone, systemTick } from '@/lib/services/bookings';
import { DomainError, backgroundExpired } from '@/core';
import { automationTick } from '@/lib/services/automation';
import { setPrepay } from '@/lib/services/clients';

export async function markPayoutsAction(formData: FormData) {
  const me = await requireMe('admin');
  const ids = formData.getAll('ids').map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  await act(() => markPayoutsPaid(deps(), me.id, ids, String(formData.get('ref') ?? '')), '/app/admin', 'Transferencia registrada y limpiador notificado');
}

export async function updateCleanerAction(formData: FormData) {
  const me = await requireMe('admin');
  const userId = String(formData.get('userId'));
  const flag = (k: string) => formData.get(k) === 'on';
  const decision = String(formData.get('decision') ?? '');
  await act(async () => {
    await asService(getSql(), async (tx) => {
      const checks = { id: flag('id_verified'), selfie: flag('selfie_verified'), bg: flag('background_checked'), minors: flag('minors_registry_checked'), refs: flag('references_checked'), pay: flag('payout_ready') };
      // date the certificate was checked (today when first ticked); only the date is kept, never the document
      const bgDate = String(formData.get('background_checked_at') ?? '');
      const bgAt = checks.bg ? (/^\d{4}-\d{2}-\d{2}$/.test(bgDate) ? bgDate : new Date().toISOString().slice(0, 10)) : null;
      if (bgAt && backgroundExpired({ background_checked_at: bgAt })) throw new DomainError('Ese certificado de antecedentes ya venció: pide uno nuevo', 'invalid_input');
      // the criminal record certificate is optional (it only adds a badge)
      if (decision === 'verify' && !(checks.id && checks.selfie && checks.minors && checks.refs && checks.pay))
        throw new DomainError('Para aprobar, marca las cinco verificaciones obligatorias', 'invalid_input');
      await tx.query(
        `update public.cleaner_profiles set id_verified = $2, selfie_verified = $3, background_checked = $4, payout_ready = $5,
           minors_registry_checked = $7, references_checked = $8, background_checked_at = $9::date,
           verification_status = case $6 when 'verify' then 'verified' when 'reject' then 'rejected'
                                 else case when verification_status = 'pending' and ($2 or $3 or $4) then 'in_review' else verification_status end end,
           updated_at = now()
         where user_id = $1`,
        [userId, checks.id, checks.selfie, checks.bg, checks.pay, decision, checks.minors, checks.refs, bgAt],
      );
      if (decision === 'suspend' || decision === 'unsuspend')
        await tx.query('update public.profiles set suspended = $2 where id = $1', [userId, decision === 'suspend']);
      if (decision === 'verify')
        await tx.query('insert into public.notifications (user_id, text) values ($1, $2)', [userId, '¡Tu cuenta fue verificada! Ya puedes aceptar trabajos.']);
      await tx.query('insert into public.audit_log (actor_id, action, detail) values ($1, $2, $3)', [me.id, 'Limpiador actualizado', `${userId} ${decision || 'checks'}`]);
    });
  }, '/app/admin', 'Limpiador actualizado');
}

export async function runTickAction() {
  await requireMe('admin');
  await act(async () => {
    await systemTick(deps());
    await automationTick(deps());
  }, '/app/admin', 'Tareas programadas ejecutadas');
}

export async function confirmTransferAction(formData: FormData) {
  const me = await requireMe('admin');
  await act(() => confirmTransfer(deps(), me.id, String(formData.get('paymentId') ?? '')), '/app/admin', 'Transferencia confirmada: la reserva quedó publicada');
}

export async function markRefundsAction(formData: FormData) {
  const me = await requireMe('admin');
  const ids = formData.getAll('ids').map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  await act(() => markRefundsDone(deps(), me.id, ids, String(formData.get('ref') ?? '')), '/app/admin', 'Reembolso registrado y cliente notificado');
}

export async function setPrepayAction(formData: FormData) {
  const me = await requireMe('admin');
  const on = formData.get('enabled') === 'on';
  await act(() => setPrepay(deps(), me.id, String(formData.get('email') ?? ''), on), '/app/admin', on ? 'Prepago habilitado y cliente notificado' : 'Prepago deshabilitado');
}
