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
import { existsSync, readFileSync, readdirSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pgliteSql } from '../src/lib/db/pglite';
import { MockProvider } from '../src/lib/payments/mock';
import {
  addPhoto,
  authorizePayment,
  createBooking,
  performAction,
  setTaskDone,
  type Deps,
} from '../src/lib/services/bookings';
import { chileToUtc } from '../src/lib/services/time';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, '.devdb/pgdata');
const UPLOADS = path.join(ROOT, '.devdb/uploads');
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
  let clock = Date.now();
  const deps: Deps = { sql: pgliteSql(db), payments: new MockProvider(), now: () => new Date(clock) };
  const q = async (sql: string, p: unknown[] = []) => (await db.query<any>(sql, p)).rows;

  const user = async (email: string, role: string, name: string) => {
    const [u] = await q('insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id', [email, JSON.stringify({ role: role === 'client' || role === 'cleaner' ? role : 'client', full_name: name })]);
    if (role === 'support' || role === 'admin') await q('update public.profiles set role = $2 where id = $1', [u.id, role]);
    return u.id as string;
  };
  const sofia = await user('anfitriona@demo.cl', 'client', 'Sofía Ramírez');
  const rodrigo = await user('administrador@demo.cl', 'client', 'Rodrigo Pérez · Andes Stays');
  const marta = await user('marta@demo.cl', 'cleaner', 'Marta Soto');
  const camila = await user('camila@demo.cl', 'cleaner', 'Camila Núñez');
  const diego = await user('diego@demo.cl', 'cleaner', 'Diego Araya');
  const laura = await user('soporte@demo.cl', 'support', 'Laura · Soporte Brillo');
  await user('admin@demo.cl', 'admin', 'Admin Brillo');

  await q(`update public.cleaner_profiles set verification_status = 'verified', id_verified = true, selfie_verified = true, background_checked = true, payout_ready = true,
           comunas = $2, equipment = $3, bio = $4 where user_id = $1`,
    [marta, ['Providencia', 'Ñuñoa', 'Santiago', 'Las Condes'], ['Aspiradora', 'Productos ecológicos', 'Plancha de vapor'], '8 años limpiando departamentos de Airbnb. Puntual y detallista.']);
  await q(`update public.cleaner_profiles set verification_status = 'verified', id_verified = true, selfie_verified = true, background_checked = true, payout_ready = true,
           comunas = $2, equipment = $3, bio = $4 where user_id = $1`,
    [camila, ['Ñuñoa', 'Macul', 'La Reina', 'Providencia', 'Las Condes', 'Vitacura'], ['Aspiradora', 'Mopa y balde'], 'Disponible tardes y fines de semana.']);
  await q(`update public.cleaner_profiles set verification_status = 'in_review', id_verified = true, comunas = $2 where user_id = $1`, [diego, ['Santiago', 'Ñuñoa']]);
  await q(`update public.profile_private set phone = '+56 9 5555 0001', rut = '12345678-5' where user_id = $1`, [marta]);

  const prop = async (owner: string, name: string, comuna: string, sqm: number, beds: number, baths: number, address: string, instructions: string, notes = '', equipment = 'cleaner') => {
    const [p] = await q(`insert into public.properties (owner_id, name, comuna, sqm, beds, baths, notes, equipment_by) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [owner, name, comuna, sqm, beds, baths, notes, equipment]);
    await q('insert into public.property_access (property_id, address, instructions) values ($1,$2,$3)', [p.id, address, instructions]);
    return p.id as string;
  };
  const p1 = await prop(sofia, 'Depto Providencia Centro', 'Providencia', 55, 1, 1, 'Av. Providencia 1234, depto 501', 'Conserjería 24 h. Llave en caja #3 (código 4821).', 'No usar cloro en el piso de madera.');
  const p2 = await prop(sofia, 'Casa Ñuñoa Garden', 'Ñuñoa', 110, 3, 2, 'Los Almendros 450', 'Caja de llaves en el portón (código 1357).', 'Perro amigable en el patio.', 'client');
  const p3 = await prop(sofia, 'Loft Bellas Artes', 'Santiago', 38, 1, 1, 'José Miguel de la Barra 480, depto 1204', 'Cerradura inteligente: el código llega por mensaje el día del servicio.', 'Reponer café y té de cortesía.');
  const p4 = await prop(rodrigo, 'Andes 101 · Las Condes', 'Las Condes', 72, 2, 2, 'Apoquindo 4500, depto 101', 'Retirar llave en conserjería con carnet.');
  const p5 = await prop(rodrigo, 'Vitacura Suite', 'Vitacura', 90, 3, 2, 'Nueva Costanera 3900, depto 72', 'Portería. Avisar al llegar.', 'Terraza con muebles de madera.', 'client');

  const chileDate = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(d);
  const dayOffset = (n: number) => chileDate(new Date(Date.now() + n * 864e5));
  const svg = (label: string, hue: number) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},55%,62%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360},60%,38%)"/></linearGradient></defs><rect width="480" height="320" fill="url(#g)"/><text x="240" y="165" font-family="Arial" font-size="26" fill="white" text-anchor="middle">${label}</text><text x="240" y="198" font-family="Arial" font-size="14" fill="white" fill-opacity=".8" text-anchor="middle">Foto de demostración</text></svg>`;
  const photo = async (bookingId: string, who: string, kind: 'before' | 'after' | 'issue', label: string, hue: number) => {
    const rel = `${bookingId}/${kind}-${Math.random().toString(36).slice(2, 8)}.svg`;
    mkdirSync(path.join(UPLOADS, bookingId), { recursive: true });
    writeFileSync(path.join(UPLOADS, rel), svg(label, hue));
    await addPhoto(deps, who, bookingId, kind, rel);
  };

  type Stage = 'created' | 'paid' | 'accepted' | 'submitted' | 'completed';
  const book = async (o: { client: string; prop: string; day: number; time?: string; cleaner?: string; stage: Stage; type?: 'turnover' | 'deep'; extras?: any[]; direct?: boolean; rating?: number; comment?: string }) => {
    const time = o.time ?? '11:00';
    const startsAt = chileToUtc(dayOffset(o.day), time);
    clock = Math.min(Date.now(), startsAt.getTime() - 3 * 864e5);
    const b = await createBooking(deps, o.client, {
      propertyId: o.prop, date: dayOffset(o.day), time, type: o.type ?? 'turnover', extras: o.extras ?? [],
      mode: o.direct ? 'direct' : 'market', cleanerId: o.direct ? o.cleaner : undefined,
    });
    if (o.stage === 'created') return b.id;
    await authorizePayment(deps, o.client, b.id);
    if (o.stage === 'paid' || !o.cleaner) return b.id;
    await performAction(deps, o.cleaner, b.id, { type: 'accept' });
    if (o.stage === 'accepted') return b.id;
    clock = startsAt.getTime() - 15 * 60e3;
    await performAction(deps, o.cleaner, b.id, { type: 'check_in' });
    await photo(b.id, o.cleaner, 'before', 'Antes · Living', 20);
    for (const t of await q('select id from public.booking_tasks where booking_id = $1', [b.id])) await setTaskDone(deps, o.cleaner, b.id, t.id, true);
    await photo(b.id, o.cleaner, 'after', 'Después · Cocina', 160);
    await photo(b.id, o.cleaner, 'after', 'Después · Baño', 185);
    clock = startsAt.getTime() + 3 * 3600e3;
    await performAction(deps, o.cleaner, b.id, { type: 'submit' });
    if (o.stage === 'submitted') return b.id;
    clock += 3600e3;
    await performAction(deps, o.client, b.id, { type: 'approve', rating: o.rating ?? 5, comment: o.comment ?? '' });
    return b.id;
  };

  // history
  await book({ client: sofia, prop: p1, day: -14, cleaner: marta, stage: 'completed', comment: 'Impecable, todo listo para el check-in.' });
  await book({ client: sofia, prop: p2, day: -10, cleaner: camila, stage: 'completed', type: 'deep', extras: ['laundry'], rating: 4, comment: 'Buen trabajo, faltó detalle en el horno.' });
  await book({ client: rodrigo, prop: p4, day: -7, cleaner: camila, stage: 'completed', comment: 'Excelente.' });
  await book({ client: sofia, prop: p3, day: -5, cleaner: marta, stage: 'completed' });

  // waiting for the host's review (submitted ~5h ago)
  const review = await book({ client: sofia, prop: p1, day: 0, time: '08:00', cleaner: marta, stage: 'submitted' });
  await q(`update public.bookings set submitted_at = now() - interval '5 hours', review_deadline = now() + interval '19 hours' where id = $1`, [review]);

  // disputes
  const d1 = await book({ client: rodrigo, prop: p4, day: -2, cleaner: camila, stage: 'submitted' });
  clock = Date.now() - 20 * 3600e3;
  await q(`update public.bookings set review_deadline = now() + interval '10 hours' where id = $1`, [d1]);
  await photo(d1, rodrigo, 'issue', 'Reclamo · Baño', 0);
  await performAction(deps, rodrigo, d1, { type: 'open_dispute', reason: 'incomplete', detail: 'El baño y el dormitorio quedaron con polvo y no se repusieron toallas. El huésped llegó a las 15:00.', refundPct: 60 });
  await performAction(deps, camila, d1, { type: 'propose', refundPct: 20, message: 'Las toallas no estaban en el clóset; dejé aviso por el chat. Propongo 20%.' });

  const d2 = await book({ client: rodrigo, prop: p5, day: -3, cleaner: marta, stage: 'submitted', type: 'deep' });
  await q(`update public.bookings set review_deadline = now() + interval '10 hours' where id = $1`, [d2]);
  clock = Date.now() - 30 * 3600e3;
  await performAction(deps, rodrigo, d2, { type: 'open_dispute', reason: 'damage', detail: 'Hay una marca nueva en el mueble de madera de la terraza.', refundPct: 100 });
  await performAction(deps, marta, d2, { type: 'propose', refundPct: 0, message: 'Las fotos del antes muestran la marca; ya estaba.' });
  await performAction(deps, marta, d2, { type: 'escalate' });

  // upcoming
  await book({ client: sofia, prop: p3, day: 1, time: '12:00', cleaner: marta, stage: 'accepted', extras: ['sheets', 'restock'] });
  await book({ client: sofia, prop: p2, day: 3, stage: 'paid', type: 'deep', extras: ['fridge'] });
  await book({ client: rodrigo, prop: p4, day: 1, time: '15:00', stage: 'paid' });
  await book({ client: rodrigo, prop: p5, day: 5, stage: 'paid', type: 'deep', extras: ['balcony'] });
  await book({ client: sofia, prop: p1, day: 2, time: '10:00', cleaner: camila, stage: 'paid', direct: true });
  await book({ client: sofia, prop: p1, day: 6, stage: 'created' });

  await q(`insert into public.booking_messages (booking_id, author_id, body)
           select id, client_id, 'Hola, el huésped sale a las 11:00. ¡Gracias!' from public.bookings where status = 'accepted' limit 1`);
  void laura;
  console.log('  Usuarios demo: anfitriona@demo.cl, administrador@demo.cl, marta@demo.cl, camila@demo.cl, diego@demo.cl, soporte@demo.cl, admin@demo.cl');
}
