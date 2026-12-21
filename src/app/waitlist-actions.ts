'use server';

import { ZodError } from 'zod';
import { track } from '@/lib/analytics';
import { getSql } from '@/lib/db/postgres';
import { joinWaitlist } from '@/lib/services/waitlist';

export type WaitlistState = { ok?: string; error?: string };

export async function joinWaitlistAction(_prev: WaitlistState, formData: FormData): Promise<WaitlistState> {
  // honeypot: real people never fill the hidden "website" field
  if (String(formData.get('website') ?? '')) return { ok: '¡Listo! Te avisaremos.' };
  if (formData.get('privacy') !== 'on') return { error: 'Acepta la política de privacidad para que podamos escribirte.' };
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
    if (e instanceof ZodError) return { error: 'Revisa tu correo y elige una opción.' };
    console.error(e);
    return { error: 'No pudimos guardar tus datos. Intenta de nuevo en un rato.' };
  }
  await track('waitlist_joined', { path: '/' });
  return { ok: '¡Listo! Te escribiremos apenas Naki llegue a tu comuna.' };
}
