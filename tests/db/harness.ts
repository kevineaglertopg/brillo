/**
 * Runs the real Supabase migrations on an embedded Postgres (PGlite) with a
 * minimal stand-in for Supabase's `auth` schema and roles, so RLS policies and
 * SQL functions can be tested without Docker or a cloud project.
 */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const MIGRATIONS = path.resolve(import.meta.dirname, '../../supabase/migrations');

const SUPABASE_STUB = readFileSync(path.resolve(import.meta.dirname, '../../supabase/dev/auth-stub.sql'), 'utf8');

export async function createDb() {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  for (const f of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(path.join(MIGRATIONS, f), 'utf8'));
  }
  return db;
}

export type Db = Awaited<ReturnType<typeof createDb>>;

export async function signUp(db: Db, email: string, meta: Record<string, unknown> = {}) {
  await asSuper(db);
  const r = await db.query<{ id: string }>(
    'insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id',
    [email, JSON.stringify(meta)],
  );
  return r.rows[0].id;
}

export async function asUser(db: Db, userId: string) {
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId]);
  await db.exec('set role authenticated');
}

export async function asService(db: Db) {
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
  await db.exec('set role service_role');
}

export async function asSuper(db: Db) {
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
}

export { pgliteSql } from '../../src/lib/db/pglite';
