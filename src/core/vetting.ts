/**
 * What every cleaner goes through before their first job.
 *
 * The criminal record certificate is OPTIONAL: the Dirección del Trabajo says it
 * can generally not be demanded, and no law requires it for cleaners (unlike
 * drivers under the Ley Uber). Cleaners who share it get a "record checked"
 * badge that clients see; not sharing it never blocks sign-up or jobs.
 *
 * Privacy rule for every step: Naki records only the result and the date of a
 * check, never the document itself (cédula photo, certificate, etc.). The
 * background certificate is shown by the cleaner and checked against the
 * Registro Civil's verification code; Ley 21.719 (art. 25) limits who may store
 * criminal records data, so the lawyer must confirm this step before launch.
 */

/** Background certificates are renewed once a year. */
export const BACKGROUND_VALID_MONTHS = 12;

export type VettingKey = 'identity' | 'background' | 'minors_registry' | 'references' | 'training' | 'payout';

export interface VettingProfile {
  id_verified: boolean;
  selfie_verified: boolean;
  background_checked: boolean;
  background_checked_at: string | Date | null;
  minors_registry_checked: boolean;
  references_checked: boolean;
  training_passed_at: string | Date | null;
  payout_ready: boolean;
}

interface StepText { title: string; detail: string; keeps: string }

export const VETTING_STEPS: { key: VettingKey; optional?: boolean; es: StepText; en: StepText }[] = [
  {
    key: 'identity',
    es: {
      title: 'Identidad: cédula vigente y selfie',
      detail: 'Comparamos una selfie en vivo con la foto de tu cédula para confirmar que eres tú.',
      keeps: 'Guardamos solo el resultado (sí/no) y la fecha.',
    },
    en: {
      title: 'Identity: valid ID card and selfie',
      detail: 'We compare a live selfie with the photo on your ID card to confirm it is you.',
      keeps: 'We only keep the result (yes/no) and the date.',
    },
  },
  {
    key: 'background',
    optional: true,
    es: {
      title: 'Certificado de antecedentes (opcional)',
      detail: `No es obligatorio. Si quieres, lo sacas gratis en registrocivil.cl con tu ClaveÚnica ("para fines especiales") y nos lo muestras. Lo validamos con su código de verificación y ganas la insignia "Antecedentes verificados", que los clientes ven al elegir. Dura ${BACKGROUND_VALID_MONTHS} meses.`,
      keeps: 'No guardamos el certificado ni su contenido: solo la fecha en que lo revisamos.',
    },
    en: {
      title: 'Criminal record certificate (optional)',
      detail: `It is not required. If you want, you get it free at registrocivil.cl with your ClaveÚnica ("for special purposes") and show it to us. We validate it with its verification code and you earn the "Record checked" badge, which clients see when choosing. It lasts ${BACKGROUND_VALID_MONTHS} months.`,
      keeps: 'We do not keep the certificate or its contents: only the date we checked it.',
    },
  },
  {
    key: 'minors_registry',
    es: {
      title: 'Registro de inhabilidades para trabajar con menores',
      detail: 'Muchos hogares tienen niños, así que consultamos tu RUT en el registro público del Registro Civil (Ley 20.594).',
      keeps: 'Guardamos solo que la consulta se hizo y la fecha.',
    },
    en: {
      title: 'Registry of people barred from working with minors',
      detail: "Many homes have children, so we check your RUT in the Registro Civil's public registry (Law 20.594).",
      keeps: 'We only keep that the check was done and the date.',
    },
  },
  {
    key: 'references',
    es: {
      title: 'Dos referencias laborales',
      detail: 'Llamamos a dos personas o empresas para las que hayas limpiado. Si es tu primer trabajo, puede ser una referencia personal más una entrevista.',
      keeps: 'Guardamos solo que se verificaron.',
    },
    en: {
      title: 'Two work references',
      detail: 'We call two people or companies you have cleaned for. If this is your first job, it can be a personal reference plus an interview.',
      keeps: 'We only keep that they were checked.',
    },
  },
  {
    key: 'training',
    es: {
      title: 'Código de conducta, política de daños y prueba',
      detail: 'Lees las reglas y qué hacer si algo se daña, respondes 5 casos prácticos y aceptas el compromiso.',
      keeps: 'Guardamos la versión que aceptaste y la fecha.',
    },
    en: {
      title: 'Code of conduct, damage policy and quiz',
      detail: 'You read the rules and what to do if something gets damaged, answer 5 practical cases and accept the commitment.',
      keeps: 'We keep the version you accepted and the date.',
    },
  },
  {
    key: 'payout',
    es: {
      title: 'Cuenta bancaria a tu nombre',
      detail: 'Para transferirte cada pago. Debe estar a nombre del mismo RUT de tu cédula.',
      keeps: 'Guardamos los datos para pagarte.',
    },
    en: {
      title: 'Bank account in your name',
      detail: 'To transfer each payment to you. It must be in the name of the same RUT as your ID card.',
      keeps: 'We keep the details to pay you.',
    },
  },
];

export function backgroundExpiresAt(p: Pick<VettingProfile, 'background_checked_at'>): Date | null {
  if (!p.background_checked_at) return null;
  const d = new Date(p.background_checked_at);
  d.setMonth(d.getMonth() + BACKGROUND_VALID_MONTHS);
  return d;
}

/** True when the certificate was checked on a known date that is now too old (the badge goes away). */
export function backgroundExpired(p: Pick<VettingProfile, 'background_checked_at'>, now = new Date()): boolean {
  const exp = backgroundExpiresAt(p);
  return exp != null && exp <= now;
}

export function vettingStatus(p: VettingProfile, conductOk: boolean, now = new Date()) {
  const done: Record<VettingKey, boolean> = {
    identity: p.id_verified && p.selfie_verified,
    background: p.background_checked && !backgroundExpired(p, now),
    minors_registry: p.minors_registry_checked,
    references: p.references_checked,
    training: conductOk && p.training_passed_at != null,
    payout: p.payout_ready,
  };
  const steps = VETTING_STEPS.map((s) => ({ ...s, done: done[s.key] }));
  const required = steps.filter((s) => !s.optional);
  return {
    steps,
    doneCount: required.filter((s) => s.done).length,
    requiredCount: required.length,
    allDone: required.every((s) => s.done),
    /** the optional certificate was shared and is still valid: show the badge */
    recordChecked: done.background,
    expired: p.background_checked && backgroundExpired(p, now),
  };
}
