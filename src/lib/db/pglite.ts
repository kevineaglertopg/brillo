import type { PGlite } from '@electric-sql/pglite';
import type { Sql } from './sql';

/** Adapt PGlite (tests, local dev database) to the app's Sql interface. */
export function pgliteSql(db: PGlite): Sql {
  const wrapTx = (tx: Pick<PGlite, 'query'>): Sql => {
    const self: Sql = {
      query: async (text, params = []) => (await tx.query<any>(text, params as any[])).rows,
      transaction: (fn) => fn(self),
    };
    return self;
  };
  return {
    query: async (text, params = []) => (await db.query<any>(text, params as any[])).rows,
    transaction: (fn) => db.transaction((tx) => fn(wrapTx(tx))),
  };
}
