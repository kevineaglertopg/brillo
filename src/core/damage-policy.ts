/**
 * "Si algo se daña o falta": who answers for what. Shown to cleaners before they
 * accept the code, to hosts on the public conduct page, and used by Support
 * when closing an incident.
 *
 * Principles (a proposal; the lawyer must review it with the claims policy):
 * - The client always deals with Naki, never has to chase the cleaner
 *   (Ley 19.496 art. 43 makes the intermediary answer to the consumer anyway).
 * - An accident reported in time never costs the cleaner money or score.
 * - Naki never deducts damage from a cleaner's pay on its own. Only a proven
 *   theft or intentional damage can be claimed from the person, through the
 *   courts or a written agreement.
 * - No insurance policy exists today: texts must not promise one.
 */

import type { BookingMode } from './types';

export type Outcome = 'accident' | 'hidden_damage' | 'pre_existing' | 'theft' | 'intentional' | 'not_proven' | 'false_claim' | 'other';
export type CompensationBy = 'naki_guarantee' | 'insurance' | 'cleaner_agreement';

export const OUTCOMES: Record<Outcome, [string, string]> = {
  accident: ['Accidente reportado a tiempo', 'Accident reported in time'],
  hidden_damage: ['Daño no reportado por el limpiador', 'Damage not reported by the cleaner'],
  pre_existing: ['Desgaste o daño previo', 'Wear or prior damage'],
  theft: ['Robo o hurto acreditado', 'Proven theft'],
  intentional: ['Daño intencional acreditado', 'Proven intentional damage'],
  not_proven: ['Sin antecedentes suficientes', 'Not enough evidence'],
  false_claim: ['Reclamo falso acreditado', 'Proven false claim'],
  other: ['Otro', 'Other'],
};

export const COMPENSATION_BY: Record<CompensationBy, [string, string]> = {
  naki_guarantee: ['Garantía Naki', 'Naki guarantee'],
  insurance: ['Seguro', 'Insurance'],
  cleaner_agreement: ['Acuerdo escrito con el limpiador', 'Written agreement with the cleaner'],
};

/** Outcomes that let Support close the account and block the RUT. */
export const BANNABLE: Outcome[] = ['theft', 'intentional'];
/** Outcomes recorded as a breach on the cleaner's record. */
export const CLEANER_FAULT: Outcome[] = ['hidden_damage', 'theft', 'intentional'];

export interface PolicyRow { situation: string; client: string; cleaner: string }

const clp = (n: number) => `$${n.toLocaleString('es-CL')}`;

export function damagePolicy(lang: 'es' | 'en', capClp: number): PolicyRow[] {
  const cap = clp(capClp);
  if (lang === 'en')
    return [
      {
        situation: 'Accidental damage the cleaner reports during the job',
        client: `Naki pays the repair or replacement with the Naki guarantee, up to ${cap} per event. Above that, Naki reviews the case.`,
        cleaner: 'Pays nothing. It does not affect their reliability score.',
      },
      {
        situation: 'Damage the client finds later that the cleaner did not report',
        client: `Naki answers just the same, with the same guarantee and cap.`,
        cleaner: 'A breach is recorded. If they hid it on purpose, it is serious and can lead to suspension. Nothing is deducted from their pay.',
      },
      {
        situation: 'Normal wear or damage that already existed (seen in the before photos)',
        client: 'Not covered.',
        cleaner: 'Nothing. That is why before photos are required.',
      },
      {
        situation: 'Proven theft or intentional damage',
        client: `Naki refunds the cleaning and compensates the value up to ${cap}, and gives the records to Carabineros, the PDI or the Prosecutor’s Office.`,
        cleaner: 'Account closed for good and RUT blocked from signing up again. Naki may claim the cost from them in court.',
      },
      {
        situation: 'Not enough evidence, or a false claim',
        client: 'No compensation. A proven false claim can close the client’s account.',
        cleaner: 'The held payment is released and no breach is recorded.',
      },
    ];
  return [
    {
      situation: 'Daño accidental que el limpiador reporta durante el turno',
      client: `Naki paga la reparación o reposición con la Garantía Naki, hasta ${cap} por evento. Sobre ese monto, Naki revisa el caso.`,
      cleaner: 'No paga nada. No afecta su índice de cumplimiento.',
    },
    {
      situation: 'Daño que el cliente encuentra después y que el limpiador no reportó',
      client: 'Naki responde igual, con la misma garantía y tope.',
      cleaner: 'Se registra una falta. Si lo escondió a propósito es grave y puede llevar a la suspensión. No se descuenta de su pago.',
    },
    {
      situation: 'Desgaste normal o daño que ya existía (se ve en las fotos del antes)',
      client: 'No se cubre.',
      cleaner: 'Nada. Por eso las fotos del antes son obligatorias.',
    },
    {
      situation: 'Robo, hurto o daño intencional acreditado',
      client: `Naki reembolsa la limpieza y compensa el valor hasta ${cap}, y entrega los registros a Carabineros, la PDI o la Fiscalía.`,
      cleaner: 'Cierre definitivo de la cuenta y bloqueo de su RUT para registrarse de nuevo. Naki puede cobrarle el costo por la vía judicial.',
    },
    {
      situation: 'Sin antecedentes suficientes, o reclamo falso',
      client: 'Sin compensación. Un reclamo falso acreditado puede cerrar la cuenta del cliente.',
      cleaner: 'Se libera el pago retenido y no se registra ninguna falta.',
    },
  ];
}

/** Naki only answers for cleaners it chose: not when the host brought their own (a replacement sent by Naki is covered). */
export const damageCovered = (mode: BookingMode) => mode !== 'byoc';

/** What a host who brings their own cleaner must know before booking. */
export function ownCleanerNotice(lang: 'es' | 'en'): string {
  return lang === 'en'
    ? "With your own cleaner, Naki doesn't cover damage, losses or theft: you sort those out with them. You still get the held payment, the checklist, the photos and Support's help. If Naki sends a replacement, that cleaning is covered."
    : 'Con tu propio limpiador, Naki no cubre daños, pérdidas ni robos: eso lo resuelves con esa persona. Sigues teniendo el pago retenido, el checklist, las fotos y la ayuda de Soporte. Si Naki envía un reemplazo, esa limpieza sí tiene cobertura.';
}

/** The promise to cleaners, in one line. */
export function cleanerPromise(lang: 'es' | 'en'): string {
  return lang === 'en'
    ? 'If you break something by accident and report it right away, Naki handles it with the client. We never deduct an accident from your pay.'
    : 'Si rompes algo sin querer y lo reportas al tiro, Naki se encarga con el cliente. Nunca descontamos un accidente de tu pago.';
}
