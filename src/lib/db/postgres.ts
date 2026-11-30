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
  client ??= postgres(process.env.DATABASE_URL, {
    prepare: false, // required by Supabase's transaction pooler
    max: Number(process.env.DB_POOL_MAX ?? 5),
    idle_timeout: 20,
    types: {
      // Our code passes JSON already serialized (same as with PGlite in tests).
      // postgres-js would JSON.stringify it again and store a JSON *string*.
      json: { to: 114, from: [114, 3802], serialize: (x: unknown) => (typeof x === 'string' ? x : JSON.stringify(x)), parse: (x: string) => JSON.parse(x) },
    },
  });
  const c = client;
  return wrap(c, (fn) => c.begin((tx) => fn(wrap(tx as unknown as PgLike, null))) as any);
}
