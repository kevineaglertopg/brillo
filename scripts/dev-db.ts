/**
 * Local development database: an embedded Postgres (PGlite) with the real
 * migrations + a Supabase auth stub, seeded with realistic demo data, served
 * over the Postgres wire protocol on localhost:54329.
 *
 *   npm run devdb          # start (seeds on first run)
 *   npm run devdb -- --reset
 *
 * Then run the app with .env.development (AUTH_MODE=dev, PAYMENT_PROVIDER=mock).
 */
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { existsSync, readFileSync, readdirSync, rmSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { pgliteSql } from '../src/lib/db/pglite';
import { DEMO_USERS, seedDemo } from '../src/lib/demo-seed';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, '.devdb/pgdata');
const PORT = Number(process.env.DEVDB_PORT ?? 54329);

if (process.argv.includes('--reset')) rmSync(path.join(ROOT, '.devdb'), { recursive: true, force: true });
const fresh = !existsSync(DATA);
mkdirSync(DATA, { recursive: true });
const db = await PGlite.create(DATA);

if (fresh) {
  console.log('→ Aplicando migraciones…');
  await db.exec(readFileSync(path.join(ROOT, 'supabase/dev/auth-stub.sql'), 'utf8'));
  const dir = path.join(ROOT, 'supabase/migrations');
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(path.join(dir, f), 'utf8'));
  console.log('→ Cargando datos de demostración…');
  await seed();
}

const server = new PGLiteSocketServer({ db, port: PORT, host: '127.0.0.1', maxConnections: 20 });
await server.start();
console.log(`✓ Base de datos de desarrollo en postgres://postgres@127.0.0.1:${PORT}/postgres`);
const stop = async () => {
  await server.stop();
  await db.close();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

// ───────────────────────── seed ─────────────────────────
async function seed() {
  for (const u of DEMO_USERS)
    await db.query('insert into auth.users (email, raw_user_meta_data) values ($1, $2)', [u.email, JSON.stringify({ role: u.role === 'cleaner' ? 'cleaner' : 'client', full_name: u.name })]);
  await seedDemo(pgliteSql(db));
  console.log('  Usuarios demo: ' + DEMO_USERS.map((u) => u.email).join(', '));
}
