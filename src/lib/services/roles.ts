import { DomainError } from '@/core';
import type { Sql } from '@/lib/db/sql';

export type Role = 'client' | 'cleaner' | 'support' | 'admin';

/** The person's role, checked in the database: pages also check, but a service never trusts its caller. */
export async function requireRole(tx: Sql, userId: string, roles: Role[], message = 'No tienes permiso para esta acción'): Promise<Role> {
  const [u] = await tx.query<{ role: Role }>('select role from public.profiles where id = $1 and not suspended', [userId]);
  if (!u || !roles.includes(u.role)) throw new DomainError(message, 'forbidden');
  return u.role;
}
