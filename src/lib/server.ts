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

/** Turn expected errors into a user-facing message; rethrow everything else. */
export function userMessage(e: unknown): string {
  if (e instanceof DomainError || e instanceof VersionConflictError) return e.message;
  if (e instanceof ZodError) return 'Revisa los datos del formulario: ' + e.issues.map((i) => i.path.join('.') || i.message).join(', ');
  console.error(e);
  return 'Ocurrió un error inesperado. Intenta nuevamente.';
}

/** Run a mutation, then redirect back with a success or error message. */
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

function withParam(url: string, k: string, v: string) {
  const [p, q = ''] = url.split('?');
  const sp = new URLSearchParams(q);
  sp.delete('ok');
  sp.delete('error');
  sp.set(k, v);
  return `${p}?${sp.toString()}`;
}
