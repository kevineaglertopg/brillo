import 'server-only';
import postgres from 'postgres';
import type { Sql } from './sql';

type PgLike = { unsafe: (q: string, p?: any[]) => Promise<any> };

function wrap(pg: PgLike, begin: (<T>(fn: (tx: Sql) => Promise<T>) => Promise<T>) | null): Sql {
  const self: Sql = {
    query: async (text, params = []) => [...(await pg.unsafe(text, params as any[]))],
    transaction: begin ?? ((fn) => fn(self)),
  };
  return self;
}

let client: ReturnType<typeof postgres> | null = null;

/** Shared connection pool. DATABASE_URL = Supabase "transaction pooler" connection string. */
export function getSql(): Sql {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL no está configurada');
  client ??= postgres(process.env.DATABASE_URL, { prepare: false, max: 5, idle_timeout: 20 });
  const c = client;
  return wrap(c, (fn) => c.begin((tx) => fn(wrap(tx as unknown as PgLike, null))) as any);
}
