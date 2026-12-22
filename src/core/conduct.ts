/**
 * Código de conducta para limpiadoras y limpiadores.
 *
 * Cada limpiador debe aceptar la versión vigente antes de tomar trabajos. Si se
 * cambia el texto de forma relevante, sube CONDUCT_VERSION: todos deberán
 * aceptarlo de nuevo antes de su próximo trabajo.
 */
// v2: adds the damage policy, the 5-case quiz and consent to the vetting checks
export const CONDUCT_VERSION = '2026-12-v2';

export interface ConductRule {
  title: string;
  detail: string;
  titleEn: string;
  detailEn: string;
}

export const CONDUCT_RULES: ConductRule[] = [
  {
    title: 'No tomes nada de la propiedad',
    detail:
      'Ni dinero, ni objetos, ni comida, ni amenities, aunque parezcan olvidados o sin valor. Tampoco "prestado". Si encuentras algo de valor fuera de lugar, déjalo visible, sácale una foto y avísale al cliente por el chat.',
    titleEn: "Don't take anything from the property",
    detailEn:
      "Not money, objects, food or amenities, even if they look forgotten or worthless. Not \"borrowed\" either. If you find something valuable out of place, leave it visible, take a photo and tell the client in the chat."
  },
  {
    title: 'Limpia solo lo que está en el checklist',
    detail:
      'No abras cajones, closets, cajas fuertes, bolsos ni documentos que no sean parte de la limpieza. Si el cliente te pide ordenar un lugar privado, que quede escrito en el chat.',
    titleEn: "Clean only what's on the checklist",
    detailEn:
      "Don't open drawers, closets, safes, bags or documents that aren't part of the cleaning. If the client asks you to tidy a private space, make sure it's written in the chat."
  },
  {
    title: 'Entra sola o solo',
    detail: 'No lleves acompañantes, niños ni mascotas, y no dejes entrar a nadie, aunque diga que viene de parte del dueño.',
    titleEn: "Go in alone",
    detailEn:
      "Don't bring companions, children or pets, and don't let anyone in, even if they say the owner sent them."
  },
  {
    title: 'La propiedad no es para uso personal',
    detail: 'No uses la ducha, la cama, la cocina, la TV ni el wifi para fines propios, y no fumes ni consumas alcohol en la propiedad.',
    titleEn: "The property is not for personal use",
    detailEn:
      "Don't use the shower, bed, kitchen, TV or wifi for yourself, and don't smoke or drink alcohol on the property."
  },
  {
    title: 'Fotos solo de evidencia',
    detail: 'Saca las fotos del antes y el después desde la app. No fotografíes documentos, personas ni objetos personales, y no publiques fotos de la propiedad en redes.',
    titleEn: "Photos only as evidence",
    detailEn:
      "Take the before and after photos in the app. Don't photograph documents, people or personal belongings, and don't post photos of the property on social media."
  },
  {
    title: 'Los códigos y llaves son confidenciales',
    detail:
      'No compartas la dirección, los códigos ni las llaves. No hagas copias. Al terminar, cierra puertas y ventanas y deja las llaves exactamente como indicó el cliente.',
    titleEn: "Codes and keys are confidential",
    detailEn:
      "Don't share the address, codes or keys. Don't make copies. When you finish, close doors and windows and leave the keys exactly as the client asked."
  },
  {
    title: 'Si rompes algo, avísalo de inmediato',
    detail:
      'Los accidentes pasan. Repórtalo desde la reserva con una foto apenas ocurra: informarlo a tiempo no baja tu índice de cumplimiento. Esconder un daño sí se considera una falta grave.',
    titleEn: "If you break something, say so right away",
    detailEn:
      "Accidents happen. Report it from the booking with a photo as soon as it happens: reporting in time doesn't lower your reliability score. Hiding damage is a serious breach."
  },
  {
    title: 'Todo se coordina dentro de Naki',
    detail:
      'No pidas ni des teléfonos para acordar limpiezas por fuera. Fuera de la app pierdes el pago asegurado y el respaldo de Soporte si hay un reclamo.',
    titleEn: "Everything is arranged inside Naki",
    detailEn:
      "Don't ask for or give phone numbers to arrange cleanings outside the app. Outside the app you lose the secured payment and Support's backing if there is a claim."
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

export const CONDUCT_CONSEQUENCES_EN = [
  'Every job leaves a record: check-in time, before and after photos, checklist and messages.',
  'If there is a claim about missing items or damage, the payment for the job stays on hold while Support reviews the evidence from both sides.',
  'If theft or a serious breach is confirmed, the account is closed for good, the client is informed and Naki hands the information to Carabineros, the PDI or the Prosecutor’s Office when appropriate.',
  'Minor breaches (for example, using the property or bringing someone along) are recorded and can lead to the account being suspended.',
];

export const CONDUCT_REMINDERS_EN = [
  'Take before photos as soon as you get in: they protect you if there is a claim later.',
  "Don't take or move personal belongings; clean only what's on the checklist.",
  'If you break something, report it right away from this page.',
  'When you leave, lock up and leave the keys as the client asked.',
];

export const HOST_SAFETY_TIPS_EN = [
  'Lock away money, jewelry, documents and valuables before each cleaning.',
  'Say in the instructions which areas must not be cleaned or opened.',
  'If you notice something is missing, report it from the booking: the case goes straight to Support.',
];

/** Pick the texts for a language. */
export function conductTexts(lang: 'es' | 'en') {
  const en = lang === 'en';
  return {
    rules: CONDUCT_RULES.map((r) => ({ title: en ? r.titleEn : r.title, detail: en ? r.detailEn : r.detail })),
    consequences: en ? CONDUCT_CONSEQUENCES_EN : CONDUCT_CONSEQUENCES,
    reminders: en ? CONDUCT_REMINDERS_EN : CONDUCT_REMINDERS,
    hostTips: en ? HOST_SAFETY_TIPS_EN : HOST_SAFETY_TIPS,
  };
}
