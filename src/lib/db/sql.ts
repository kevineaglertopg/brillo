/**
 * Minimal SQL interface used by all server code. Production uses `postgres`
 * (Supabase connection string); tests use PGlite with the same migrations.
 */
export interface Sql {
  query<T = Record<string, any>>(text: string, params?: unknown[]): Promise<T[]>;
  /** Run `fn` in a transaction. Calling it on a transaction handle reuses that transaction. */
  transaction<T>(fn: (tx: Sql) => Promise<T>): Promise<T>;
}

/** Run with the user's identity so Postgres RLS applies (same mechanism Supabase's API uses). */
export function asUser<T>(sql: Sql, userId: string, fn: (tx: Sql) => Promise<T>): Promise<T> {
  return sql.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
    await tx.query('set local role authenticated');
    return fn(tx);
  });
}

/** Run as the trusted backend (bypasses RLS). Only for server code that already checked permissions. */
export function asService<T>(sql: Sql, fn: (tx: Sql) => Promise<T>): Promise<T> {
  return sql.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', '', true)`);
    await tx.query('set local role service_role');
    return fn(tx);
  });
}

export class VersionConflictError extends Error {
  constructor() {
    super('La reserva cambió mientras realizabas la acción. Recarga e intenta de nuevo.');
    this.name = 'VersionConflictError';
  }
}

export const isVersionConflict = (e: unknown) => e instanceof Error && /version_conflict/.test(e.message);

/** A feature's tables or columns may not exist yet: the code can be deployed before its migration. */
export const isMissingTable = (e: unknown) => ['42P01', '42703'].includes((e as { code?: string } | null)?.code ?? '');
