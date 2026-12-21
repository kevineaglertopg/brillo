'use server';

import { requireMe } from '@/lib/auth';
import { act, deps } from '@/lib/server';
import { excuseIncident } from '@/lib/services/bookings';
import { closeIncident } from '@/lib/services/safety';

export async function excuseIncidentAction(formData: FormData) {
  const me = await requireMe('support', 'admin');
  await act(
    () => excuseIncident(deps(), me.id, Number(formData.get('incidentId')), String(formData.get('note') ?? '')),
    '/app/casos',
    'Incidencia justificada: ya no afecta el índice de cumplimiento',
  );
}

export async function closeIncidentReportAction(formData: FormData) {
  const me = await requireMe('support', 'admin');
  await act(() => closeIncident(deps(), me.id, Number(formData.get('id')), String(formData.get('resolution') ?? '')), '/app/casos', 'Reporte cerrado y notificado');
}
