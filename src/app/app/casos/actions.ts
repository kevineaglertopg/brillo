'use server';

import { requireMe } from '@/lib/auth';
import { act, deps } from '@/lib/server';
import { excuseIncident } from '@/lib/services/bookings';

export async function excuseIncidentAction(formData: FormData) {
  const me = await requireMe('support', 'admin');
  await act(
    () => excuseIncident(deps(), me.id, Number(formData.get('incidentId')), String(formData.get('note') ?? '')),
    '/app/casos',
    'Incidencia justificada: ya no afecta el índice de cumplimiento',
  );
}
