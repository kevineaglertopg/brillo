'use server';

import { ZodError } from 'zod';
import { track } from '@/lib/analytics';
import { getSql } from '@/lib/db/postgres';
import { getI18n } from '@/lib/i18n/server';
import { joinWaitlist } from '@/lib/services/waitlist';

export type WaitlistState = { ok?: string; error?: string };

export async function joinWaitlistAction(_prev: WaitlistState, formData: FormData): Promise<WaitlistState> {
  const { t } = await getI18n();
  // honeypot: real people never fill the hidden "website" field
  if (String(formData.get('website') ?? '')) return { ok: t('¡Listo! Te avisaremos.', 'Done! We will let you know.') };
  if (formData.get('privacy') !== 'on') return { error: t('Acepta la política de privacidad para que podamos escribirte.', 'Please accept the privacy policy so we can write to you.') };
  try {
    await joinWaitlist(getSql(), {
      email: String(formData.get('email') ?? ''),
      name: String(formData.get('name') ?? ''),
      segment: String(formData.get('segment') ?? '') as never,
      comuna: String(formData.get('comuna') ?? ''),
      properties: formData.get('properties') ? String(formData.get('properties')) as never : undefined,
      source: String(formData.get('source') ?? '').slice(0, 80) || undefined,
    });
  } catch (e) {
    if (e instanceof ZodError) return { error: t('Revisa tu correo y elige una opción.', 'Check your email and choose an option.') };
    console.error(e);
    return { error: t('No pudimos guardar tus datos. Intenta de nuevo en un rato.', 'We could not save your details. Please try again in a while.') };
  }
  await track('waitlist_joined', { path: '/' });
  return { ok: t('¡Listo! Te escribiremos apenas Naki llegue a tu comuna.', 'Done! We will write to you as soon as Naki reaches your area.') };
}
