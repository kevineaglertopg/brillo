import { describe, expect, it } from 'vitest';
import { buildChecklist } from '@/core/checklist';
import { EXTRAS, cleaningLabel } from '@/core/types';
import { DEFAULT_SETTINGS } from '@/core/settings';
import { langFromAcceptLanguage, makeI18n } from '..';
import { hasEnglish, translateToEnglish } from '../dict';

describe('i18n', () => {
  it('picks the language from Accept-Language, defaulting to Spanish', () => {
    expect(langFromAcceptLanguage('en-US,en;q=0.9')).toBe('en');
    expect(langFromAcceptLanguage('es-CL,es;q=0.9,en;q=0.8')).toBe('es');
    expect(langFromAcceptLanguage('fr-FR,en;q=0.5')).toBe('en');
    expect(langFromAcceptLanguage('de-DE')).toBe('es');
    expect(langFromAcceptLanguage(null)).toBe('es');
  });

  it('t() and tr() follow the language', () => {
    expect(makeI18n('es').t('Hola', 'Hi')).toBe('Hola');
    expect(makeI18n('en').t('Hola', 'Hi')).toBe('Hi');
    expect(makeI18n('es').tr('Reserva cancelada.')).toBe('Reserva cancelada.');
    expect(makeI18n('en').tr('Reserva cancelada.')).toBe('Booking cancelled.');
    expect(makeI18n('en').tr('texto libre del usuario')).toBe('texto libre del usuario');
  });

  it('translates every checklist item and label from the core', () => {
    for (const usage of ['short_rental', 'home', 'office'] as const)
      for (const type of ['turnover', 'deep'] as const) {
        const items = buildChecklist({ sqm: 80, beds: 2, baths: 2 }, type, Object.keys(EXTRAS) as (keyof typeof EXTRAS)[], usage);
        for (const i of items) {
          expect(hasEnglish(i.zone), i.zone).toBe(true);
          expect(hasEnglish(i.label), i.label).toBe(true);
        }
        const label = cleaningLabel(type, usage);
        expect(hasEnglish(label), label).toBe(true);
      }
    for (const tier of DEFAULT_SETTINGS.loyaltyTiers) expect(hasEnglish(tier.label), tier.label).toBe(true);
  });

  it('translates templated notifications and history', () => {
    expect(translateToEnglish('Tu pago de $25.000 fue liberado. Te lo transferimos hoy antes de las 23:59.')).toBe(
      "Your payment of $25.000 was released. We'll transfer it today before 23:59.",
    );
    expect(translateToEnglish('Nuevo trabajo disponible en Ñuñoa (NK-123).')).toBe('New job available in Ñuñoa (NK-123).');
    expect(translateToEnglish('Cliente propone 30% de reembolso')).toBe('Client proposes a 30% refund');
    expect(translateToEnglish('Pago del cliente (aprobado por el cliente)')).toBe('Client payment (approved by the client)');
    expect(translateToEnglish('Reembolso 30% (decisión de Soporte)')).toBe('30% refund (Support decision)');
    expect(translateToEnglish('Limpiador aceptó la reserva (comisión 5%: Cliente recurrente)')).toBe('Cleaner accepted the booking (commission 5%: Repeat client)');
  });
  it('translates safety notifications and messages', () => {
    expect(translateToEnglish('URGENTE: Objeto faltante reportado en NK-12. Revisa la reserva y contacta a ambas partes.')).toBe(
      'URGENT: Missing item reported on NK-12. Check the booking and contact both sides.',
    );
    expect(translateToEnglish('Daño accidental reportado en NK-12. Revisa la reserva y contacta a ambas partes.')).toBe(
      'Accidental damage reported on NK-12. Check the booking and contact both sides.',
    );
    expect(translateToEnglish('El limpiador reportó: Daño accidental')).toBe('The cleaner reported: Accidental damage');
    expect(translateToEnglish('Puedes reportar desde que empieza la limpieza y hasta 7 días después')).toBe('You can report from the start of the cleaning until 7 days later');
    expect(hasEnglish('Antes de tomar trabajos debes leer y aceptar el código de conducta (en Mi perfil).')).toBe(true);
    expect(hasEnglish('Cliente reportó un objeto faltante: caso enviado directo a Soporte')).toBe(true);
    expect(hasEnglish('Sube al menos 1 foto del antes para hacer check-in: muestra cómo encontraste la propiedad y te protege si hay un reclamo.')).toBe(true);
  });
});
