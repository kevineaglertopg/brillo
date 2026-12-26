import 'server-only';
import { redirect } from 'next/navigation';
import { DomainError } from '@/core';
import { getSql } from './db/postgres';
import { VersionConflictError } from './db/sql';
import { getPaymentProvider, getPaymentProviders } from './payments';
import type { Deps } from './services/bookings';
import { ZodError } from 'zod';

export function deps(): Deps {
  return { sql: getSql(), payments: getPaymentProvider(), providers: getPaymentProviders() };
}

/** Form fields as people see them, for validation messages. */
const FIELDS: Record<string, string> = {
  propertyId: 'propiedad', date: 'fecha', time: 'hora de inicio', deadline: 'hora límite', cleanerId: 'limpiador', notes: 'instrucciones',
  name: 'nombre', comuna: 'comuna', sqm: 'metros cuadrados', beds: 'dormitorios', baths: 'baños', address: 'dirección', instructions: 'acceso',
  detail: 'descripción (mínimo 10 caracteres)', note: 'explicación', refundPct: 'porcentaje de reembolso', rating: 'calificación', tip: 'propina', comment: 'comentario',
  bio: 'sobre ti', phone: 'teléfono', rut: 'RUT', comunas: 'comunas', equipment: 'equipo',
};
/** Turn expected errors into a user-facing message; rethrow everything else. */
export function userMessage(e: unknown): string {
  if (e instanceof DomainError || e instanceof VersionConflictError) return e.message;
  if (e instanceof ZodError) {
    const names = [...new Set(e.issues.map((i) => FIELDS[String(i.path[0])]).filter(Boolean))];
    return names.length ? `Revisa estos datos: ${names.join(', ')}` : 'Revisa los datos del formulario';
  }
  console.error(e);
  return 'Ocurrió un error inesperado. Intenta nuevamente.';
}

/**
 * Run a mutation, then redirect back with a success or error message.
 * With a #section in `back`, the page shows the message in that section (see `flashFrom`).
 */
export async function act(fn: () => Promise<unknown>, back: string, ok?: string | (() => string)): Promise<never> {
  let target: string;
  try {
    await fn();
    target = withParam(back, 'ok', (typeof ok === 'function' ? ok() : ok) ?? 'Listo');
  } catch (e) {
    target = withParam(back, 'error', userMessage(e));
  }
  redirect(target);
}

export function withParam(url: string, k: string, v: string) {
  const [base, hash] = url.split('#');
  const [p, q = ''] = base.split('?');
  const sp = new URLSearchParams(q);
  sp.delete('en');
  sp.delete('ok');
  sp.delete('error');
  sp.set(k, v);
  if (hash) sp.set('en', hash);
  return `${p}?${sp.toString()}${hash ? `#${hash}` : ''}`;
}
