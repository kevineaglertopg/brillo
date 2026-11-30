/**
 * Runs the real Supabase migrations on an embedded Postgres (PGlite) with a
 * minimal stand-in for Supabase's `auth` schema and roles, so RLS policies and
 * SQL functions can be tested without Docker or a cloud project.
 */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const MIGRATIONS = path.resolve(import.meta.dirname, '../../supabase/migrations');

const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text unique,
    raw_user_meta_data jsonb not null default '{}'
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema public, auth to anon, authenticated, service_role;
  grant select on auth.users to service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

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

import type { Sql } from '../../src/lib/db/sql';

/** Adapt PGlite to the app's Sql interface (same code path as production). */
export function pgliteSql(db: Db): Sql {
  const wrapTx = (tx: { query: Db['query'] }): Sql => {
    const self: Sql = {
      query: async (text, params = []) => (await tx.query<any>(text, params as any[])).rows,
      transaction: (fn) => fn(self),
    };
    return self;
  };
  return {
    query: async (text, params = []) => (await db.query<any>(text, params as any[])).rows,
    transaction: (fn) => db.transaction((tx) => fn(wrapTx(tx as any))),
  };
}
