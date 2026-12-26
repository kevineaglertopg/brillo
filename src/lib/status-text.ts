import type { BookingStatus } from '@/core/types';

/** [Spanish, English] */
export const STATUS_TEXT: Record<BookingStatus, [string, string]> = {
  requested: ['Solicitud directa', 'Direct request'],
  open: ['Buscando limpiador', 'Finding a cleaner'],
  accepted: ['Confirmada', 'Confirmed'],
  in_progress: ['En curso', 'In progress'],
  submitted: ['Por aprobar', 'To approve'],
  disputed: ['En revisión', 'Under review'],
  completed: ['Completada', 'Completed'],
  cancelled: ['Cancelada', 'Cancelled'],
  refunded: ['Reembolsada', 'Refunded'],
};
