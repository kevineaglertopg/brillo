/**
 * Código de conducta para limpiadoras y limpiadores.
 *
 * Cada limpiador debe aceptar la versión vigente antes de tomar trabajos. Si se
 * cambia el texto de forma relevante, sube CONDUCT_VERSION: todos deberán
 * aceptarlo de nuevo antes de su próximo trabajo.
 */
export const CONDUCT_VERSION = '2026-12-v1';

export interface ConductRule {
  title: string;
  detail: string;
}

export const CONDUCT_RULES: ConductRule[] = [
  {
    title: 'No tomes nada de la propiedad',
    detail:
      'Ni dinero, ni objetos, ni comida, ni amenities, aunque parezcan olvidados o sin valor. Tampoco "prestado". Si encuentras algo de valor fuera de lugar, déjalo visible, sácale una foto y avísale al cliente por el chat.',
  },
  {
    title: 'Limpia solo lo que está en el checklist',
    detail:
      'No abras cajones, closets, cajas fuertes, bolsos ni documentos que no sean parte de la limpieza. Si el cliente te pide ordenar un lugar privado, que quede escrito en el chat.',
  },
  {
    title: 'Entra sola o solo',
    detail: 'No lleves acompañantes, niños ni mascotas, y no dejes entrar a nadie, aunque diga que viene de parte del dueño.',
  },
  {
    title: 'La propiedad no es para uso personal',
    detail: 'No uses la ducha, la cama, la cocina, la TV ni el wifi para fines propios, y no fumes ni consumas alcohol en la propiedad.',
  },
  {
    title: 'Fotos solo de evidencia',
    detail: 'Saca las fotos del antes y el después desde la app. No fotografíes documentos, personas ni objetos personales, y no publiques fotos de la propiedad en redes.',
  },
  {
    title: 'Los códigos y llaves son confidenciales',
    detail:
      'No compartas la dirección, los códigos ni las llaves. No hagas copias. Al terminar, cierra puertas y ventanas y deja las llaves exactamente como indicó el cliente.',
  },
  {
    title: 'Si rompes algo, avísalo de inmediato',
    detail:
      'Los accidentes pasan. Repórtalo desde la reserva con una foto apenas ocurra: informarlo a tiempo no baja tu índice de cumplimiento. Esconder un daño sí se considera una falta grave.',
  },
  {
    title: 'Todo se coordina dentro de Naki',
    detail:
      'No pidas ni des teléfonos para acordar limpiezas por fuera. Fuera de la app pierdes el pago asegurado y el respaldo de Soporte si hay un reclamo.',
  },
];

export const CONDUCT_CONSEQUENCES = [
  'Cada turno deja registro: hora de check-in, fotos del antes y el después, checklist y mensajes.',
  'Ante un reclamo por pérdida de objetos o daños, el pago del turno queda retenido mientras Soporte revisa las evidencias de ambas partes.',
  'Si se confirma un robo o una falta grave, la cuenta se cierra de forma definitiva, se informa al cliente y Naki entrega la información a Carabineros, la PDI o la Fiscalía cuando corresponda.',
  'Las faltas menores (por ejemplo, usar la propiedad o entrar acompañado) se registran y pueden llevar a la suspensión de la cuenta.',
];

/** Short reminders shown on the job page before and during a cleaning. */
export const CONDUCT_REMINDERS = [
  'Saca fotos del antes apenas entres: te protegen si después hay un reclamo.',
  'No tomes ni muevas objetos personales; limpia solo lo del checklist.',
  'Si rompes algo, repórtalo al tiro desde esta página.',
  'Al salir, cierra todo y deja las llaves como indicó el cliente.',
];

/** Safety tips for hosts (shown when they add properties or book). */
export const HOST_SAFETY_TIPS = [
  'Guarda dinero, joyas, documentos y objetos de valor bajo llave antes de cada limpieza.',
  'Indica en las instrucciones qué zonas no se deben limpiar ni abrir.',
  'Si notas que falta algo, repórtalo desde la reserva: el caso pasa directo a Soporte.',
];

export function conductAccepted(version: string | null | undefined): boolean {
  return version === CONDUCT_VERSION;
}
