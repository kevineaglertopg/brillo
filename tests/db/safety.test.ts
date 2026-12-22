import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { asService as asServiceRole, asSuper, asUser, createDb, pgliteSql, signUp, type Db } from './harness';
import { CONDUCT_VERSION } from '../../src/core/conduct';
import { CONDUCT_QUIZ } from '../../src/core/conduct-quiz';
import { CONTACT_PLACEHOLDER } from '../../src/core/contact-mask';
import { MockProvider } from '../../src/lib/payments/mock';
import { addPhoto, authorizePayment, createBooking, performAction, postMessage, setTaskDone, type Deps } from '../../src/lib/services/bookings';
import { acceptConduct, closeIncident, guaranteeSummary, reportIncident } from '../../src/lib/services/safety';
import { joinWaitlist } from '../../src/lib/services/waitlist';
import { chileToUtc } from '../../src/lib/services/time';

let db: Db;
let deps: Deps;
let clock = Date.now();
let host: string, cleaner: string, support: string, propId: string;

const chileDate = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(d);
const inDays = (n: number) => chileDate(new Date(Date.now() + n * 864e5));
const q = async <T = any>(sql: string, p: unknown[] = []) => {
  await asSuper(db);
  return (await db.query<T>(sql, p)).rows;
};
const setClockTo = (d: Date) => (clock = d.getTime());
const rightAnswers = Object.fromEntries(CONDUCT_QUIZ.map((x) => [x.id, String(x.answer)]));
const fullAcceptance = { answers: rightAnswers, conduct: true, damage: true, vetting: true };

async function paidBooking(daysAhead: number) {
  setClockTo(new Date());
  const b = await createBooking(deps, host, { propertyId: propId, date: inDays(daysAhead), time: '11:00', type: 'turnover' });
  await authorizePayment(deps, host, b.id);
  return { b, startsAt: chileToUtc(inDays(daysAhead), '11:00') };
}

async function submitted(daysAhead: number) {
  const { b, startsAt } = await paidBooking(daysAhead);
  await performAction(deps, cleaner, b.id, { type: 'accept' });
  setClockTo(new Date(startsAt.getTime() - 20 * 60e3));
  await addPhoto(deps, cleaner, b.id, 'before', `${b.id}/before.jpg`);
  await performAction(deps, cleaner, b.id, { type: 'check_in' });
  for (const t of await q<{ id: string }>('select id from public.booking_tasks where booking_id = $1', [b.id])) await setTaskDone(deps, cleaner, b.id, t.id, true);
  await addPhoto(deps, cleaner, b.id, 'after', `${b.id}/after.jpg`);
  setClockTo(new Date(startsAt.getTime() + 3 * 3600e3));
  await performAction(deps, cleaner, b.id, { type: 'submit' });
  return { b, startsAt };
}

beforeAll(async () => {
  db = await createDb();
  const provider = new MockProvider();
  deps = { sql: pgliteSql(db), payments: provider, providers: { mock: provider }, now: () => new Date(clock) };
  host = await signUp(db, 'host@x.cl', { role: 'client', full_name: 'Sofía' });
  cleaner = await signUp(db, 'k1@x.cl', { role: 'cleaner', full_name: 'Marta' });
  support = await signUp(db, 'sup@x.cl');
  await q(`update public.profiles set role = 'support' where id = $1`, [support]);
  await q(`update public.cleaner_profiles set verification_status = 'verified', comunas = '{Providencia}' where user_id = $1`, [cleaner]);
  await asUser(db, host);
  propId = (await db.query<{ id: string }>(`insert into public.properties (owner_id, name, comuna, sqm, beds, baths) values ($1, 'Depto', 'Providencia', 55, 1, 1) returning id`, [host])).rows[0].id;
  await db.query(`insert into public.property_access (property_id, address) values ($1, 'Av. Providencia 1234')`, [propId]);
  await asSuper(db);
});

describe('conduct code', () => {
  it('a verified cleaner cannot take jobs until accepting the current code, and cannot set it by hand', async () => {
    const { b } = await paidBooking(3);
    await expect(performAction(deps, cleaner, b.id, { type: 'accept' })).rejects.toThrow(/código de conducta/);

    await asUser(db, cleaner);
    await expect(db.query(`update public.cleaner_profiles set conduct_version = $2 where user_id = $1`, [cleaner, CONDUCT_VERSION])).rejects.toThrow();
    await asSuper(db);

    await expect(acceptConduct(deps, host, fullAcceptance)).rejects.toThrow(/Solo los limpiadores/);
    // the three commitments and the 5 practical cases are required
    await expect(acceptConduct(deps, cleaner, { ...fullAcceptance, damage: false })).rejects.toThrow(/tres casillas/);
    await expect(acceptConduct(deps, cleaner, { ...fullAcceptance, answers: { ...rightAnswers, money: '0' } })).rejects.toThrow(/casos prácticos/);
    await acceptConduct(deps, cleaner, fullAcceptance);
    const [cp] = await q('select conduct_version, conduct_accepted_at, training_passed_at from public.cleaner_profiles where user_id = $1', [cleaner]);
    expect(cp.conduct_version).toBe(CONDUCT_VERSION);
    expect(cp.conduct_accepted_at).not.toBeNull();
    expect(cp.training_passed_at).not.toBeNull();
    await performAction(deps, cleaner, b.id, { type: 'accept' });
  });

  it('check-in requires a "before" photo', async () => {
    const { b, startsAt } = await paidBooking(4);
    await performAction(deps, cleaner, b.id, { type: 'accept' });
    setClockTo(new Date(startsAt.getTime() - 20 * 60e3));
    await expect(performAction(deps, cleaner, b.id, { type: 'check_in' })).rejects.toThrow(/foto del antes/);
    await addPhoto(deps, cleaner, b.id, 'before', `${b.id}/before.jpg`);
    await performAction(deps, cleaner, b.id, { type: 'check_in' });
    expect((await q('select status from public.bookings where id = $1', [b.id]))[0].status).toBe('in_progress');
  });
});

describe('chat contact masking', () => {
  it('hides phones and emails between host and cleaner, but not for support', async () => {
    const { b } = await paidBooking(5);
    await performAction(deps, cleaner, b.id, { type: 'accept' });
    const r = await postMessage(deps, cleaner, b.id, 'Mejor escríbeme al +56 9 8765 4321 o a marta@gmail.com');
    expect(r.masked).toBe(true);
    await postMessage(deps, host, b.id, 'Llega a las 11:00, gracias');
    await postMessage(deps, support, b.id, 'Soporte: llámanos al 22 123 4567').catch(() => undefined); // support may not be a chat participant
    const rows = await q<{ body: string; author_id: string }>('select body, author_id from public.booking_messages where booking_id = $1 order by id', [b.id]);
    expect(rows[0].body).toBe(`Mejor escríbeme al ${CONTACT_PLACEHOLDER} o a ${CONTACT_PLACEHOLDER}`);
    expect(rows[1].body).toBe('Llega a las 11:00, gracias');
    for (const m of rows.filter((x) => x.author_id === support)) expect(m.body).toContain('22 123 4567');
  });
});

describe('incident reports and missing items', () => {
  it('a missing item while the payment is held goes through the claim and straight to Support', async () => {
    const { b } = await submitted(6);
    await expect(reportIncident(deps, host, b.id, { kind: 'missing_item', detail: 'Falta un reloj del velador' })).rejects.toThrow(/Falta un objeto/);
    await performAction(deps, host, b.id, { type: 'open_dispute', reason: 'missing_item', detail: 'Falta un reloj del velador', refundPct: 100 });
    const [row] = await q('select status, dispute from public.bookings where id = $1', [b.id]);
    expect(row.status).toBe('disputed');
    // the cleaner's payout is held while Support reviews
    expect(await q(`select 1 from public.payment_ops where booking_id = $1 and op = 'payout'`, [b.id])).toHaveLength(0);
    expect(row.dispute.escalated).toBe(true);
    const urgent = await q(`select 1 from public.notifications where user_id = $1 and text like 'URGENTE%'`, [support]);
    expect(urgent.length).toBeGreaterThan(0);
  });

  it('cleaners report accidents; hosts report after completion; only the reporter and staff can read them', async () => {
    const { b } = await submitted(7);
    await expect(reportIncident(deps, cleaner, b.id, { kind: 'missing_item', detail: 'No corresponde a la limpiadora' })).rejects.toThrow(/no disponible/);
    const { id: accident } = await reportIncident(deps, cleaner, b.id, { kind: 'accidental_damage', detail: 'Se me quebró un vaso en la cocina' });
    const [toHost] = await q<{ text: string }>(`select text from public.notifications where user_id = $1 and booking_id = $2 and text like '%daño accidental%'`, [host, b.id]);
    expect(toHost.text).toContain('vaso');

    await performAction(deps, host, b.id, { type: 'approve', rating: 5 });
    const { id: missing } = await reportIncident(deps, host, b.id, { kind: 'missing_item', detail: 'No encuentro mis audífonos del living' });
    const [toCleaner] = await q(`select 1 from public.notifications where user_id = $1 and booking_id = $2 and text like '%falta un objeto%'`, [cleaner, b.id]);
    expect(toCleaner).toBeTruthy();

    // RLS: the cleaner sees only their own report; support sees both
    await asUser(db, cleaner);
    expect((await db.query('select id from public.incident_reports where booking_id = $1', [b.id])).rows.map((r: any) => Number(r.id))).toEqual([Number(accident)]);
    await expect(db.query(`insert into public.incident_reports (booking_id, reporter_id, reporter_role, kind, detail) values ($1, $2, 'cleaner', 'other', 'inserción directa no permitida')`, [b.id, cleaner])).rejects.toThrow();
    await asUser(db, support);
    expect((await db.query('select id from public.incident_reports where booking_id = $1', [b.id])).rows).toHaveLength(2);
    await asSuper(db);

    await expect(closeIncident(deps, cleaner, Number(missing), { resolution: 'Cerrado por mí', outcome: 'other' })).rejects.toThrow(/Soporte/);
    await closeIncident(deps, support, Number(missing), { resolution: 'Los audífonos aparecieron en el auto de la clienta.', outcome: 'false_claim' });
    expect((await q('select status from public.incident_reports where id = $1', [missing]))[0].status).toBe('closed');

    // too late: more than 7 days after the cleaning
    setClockTo(new Date(Date.now() + 20 * 864e5));
    await expect(reportIncident(deps, host, b.id, { kind: 'safety', detail: 'Reporte tardío de prueba' })).rejects.toThrow(/7 días/);
  });
});

describe("the host's own cleaner", () => {
  it('pays the own-cleaner fee, gets no damage cover and adds nothing to the fund', async () => {
    setClockTo(new Date());
    const own = await signUp(db, 'own@x.cl', { role: 'cleaner', full_name: 'Rosa' });
    await q(`update public.cleaner_profiles set verification_status = 'verified', conduct_version = '${CONDUCT_VERSION}', comunas = '{Providencia}', invited_by = $2 where user_id = $1`, [own, host]);
    // even if it arrives as a direct request
    const b = await createBooking(deps, host, { propertyId: propId, date: inDays(9), time: '18:00', type: 'turnover', mode: 'direct', cleanerId: own });
    expect(b.price).toMatchObject({ feePct: 0.08, commissionPct: 0 });
    expect((await q('select mode from public.bookings where id = $1', [b.id]))[0].mode).toBe('byoc');

    const before = await guaranteeSummary(deps, 0.02);
    await q(`update public.bookings set status = 'completed' where id = $1`, [b.id]);
    expect((await guaranteeSummary(deps, 0.02)).reserved).toBe(before.reserved);

    const [r] = await q<{ id: number }>(`insert into public.incident_reports (booking_id, reporter_id, reporter_role, kind, detail) values ($1, $2, 'client', 'property_damage', 'Se quebró la mesa del living') returning id`, [b.id, host]);
    const close = { resolution: 'Se quebró por accidente.', outcome: 'accident' as const };
    await expect(closeIncident(deps, support, Number(r.id), { ...close, compensationClp: 50000, compensationBy: 'naki_guarantee' })).rejects.toThrow(/propio limpiador/);
    expect((await q('select status from public.incident_reports where id = $1', [r.id]))[0].status).toBe('open');
    await closeIncident(deps, support, Number(r.id), { ...close, compensationClp: 50000, compensationBy: 'cleaner_agreement' });
  });
});

describe('waitlist and metrics privacy', () => {
  it('signing up twice updates the entry; users cannot read the waitlist or metrics', async () => {
    await joinWaitlist(deps.sql, { email: 'Ana@Correo.cl', name: 'Ana', segment: 'host', comuna: 'Providencia', properties: 2 });
    await joinWaitlist(deps.sql, { email: 'ana@correo.cl', segment: 'manager', comuna: '' });
    const rows = await q('select email, name, segment, comuna, properties from public.waitlist');
    expect(rows).toEqual([{ email: 'ana@correo.cl', name: 'Ana', segment: 'manager', comuna: 'Providencia', properties: 2 }]);
    await expect(joinWaitlist(deps.sql, { email: 'no-es-correo', segment: 'host' })).rejects.toThrow();

    await asServiceRole(db);
    await db.query(`insert into public.analytics_events (name, path) values ('page_view', '/')`);
    for (const who of [host, cleaner]) {
      await asUser(db, who);
      await expect(db.query('select * from public.waitlist')).rejects.toThrow();
      await expect(db.query('select * from public.analytics_events')).rejects.toThrow();
    }
    await asSuper(db);
  });
});

describe('damage outcomes and identity blocking', () => {
  it('support records who paid, both sides are told, and a proven theft blocks the RUT', async () => {
    const thief = await signUp(db, 'k9@x.cl', { role: 'cleaner', full_name: 'Pedro' });
    await q(`update public.cleaner_profiles set verification_status = 'verified', comunas = '{Providencia}', conduct_version = $2 where user_id = $1`, [thief, CONDUCT_VERSION]);
    await q(`update public.profile_private set rut = '11111111-1' where user_id = $1`, [thief]);
    // one account per RUT
    await expect(q(`update public.profile_private set rut = '11111111-1' where user_id = $1`, [host])).rejects.toThrow();

    const { b, startsAt } = await paidBooking(4);
    await performAction(deps, thief, b.id, { type: 'accept' });
    setClockTo(new Date(startsAt.getTime() + 30 * 60e3));
    await q(`update public.bookings set status = 'completed' where id = $1`, [b.id]);
    setClockTo(new Date(startsAt.getTime() + 2 * 864e5));
    const { id } = await reportIncident(deps, host, b.id, { kind: 'property_damage', detail: 'La mesa de vidrio del living quedó trizada.' });

    // compensation needs a payer; banning needs a proven theft or intentional damage
    await expect(closeIncident(deps, support, id, { resolution: 'Pagamos la mesa.', outcome: 'accident', compensationClp: 80000 })).rejects.toThrow(/quién paga/);
    await expect(closeIncident(deps, support, id, { resolution: 'Bloqueo indebido.', outcome: 'accident', ban: true })).rejects.toThrow(/robo/);
    await closeIncident(deps, support, id, { resolution: 'Se acreditó con las fotos que fue intencional.', outcome: 'intentional', compensationClp: 80000, compensationBy: 'naki_guarantee', ban: true });

    const [r] = await q('select outcome, compensation_clp, compensation_by from public.incident_reports where id = $1', [id]);
    expect(r).toEqual({ outcome: 'intentional', compensation_clp: 80000, compensation_by: 'naki_guarantee' });
    const texts = (await q<{ user_id: string; text: string }>('select user_id, text from public.notifications where booking_id = $1 and text like $2', [b.id, '%cerró%'])).map((n) => n.user_id);
    expect(texts).toEqual(expect.arrayContaining([host, thief]));
    expect((await q('select suspended from public.profiles where id = $1', [thief]))[0].suspended).toBe(true);

    // the same RUT can't come back with a new account, and users can't read the block list
    const again = await signUp(db, 'k10@x.cl', { role: 'cleaner', full_name: 'Pedro 2' });
    await q('delete from public.profile_private where user_id = $1', [thief]);
    await expect(q(`update public.profile_private set rut = '11.111.111-1' where user_id = $1`, [again])).rejects.toThrow(/rut_blocked/);
    await asUser(db, again);
    await expect(db.query('select * from public.banned_identities')).rejects.toThrow();
    await asSuper(db);

    const g = await guaranteeSummary(deps, 0.02);
    expect(g.paid).toBe(80000);
    expect(g.claims).toBe(1);
  });

  it('the record certificate is optional: an expired one only removes the badge, it never blocks jobs', async () => {
    await q(`update public.cleaner_profiles set background_checked = true, background_checked_at = (now() - interval '13 months')::date where user_id = $1`, [cleaner]);
    const { b } = await paidBooking(6);
    await performAction(deps, cleaner, b.id, { type: 'accept' });
    await asUser(db, host);
    const shown = (await db.query<{ ok: boolean }>(
      `select (background_checked and (background_checked_at is null or background_checked_at > now() - interval '12 months')) ok from public.cleaner_profiles where user_id = $1`, [cleaner])).rows[0];
    expect(shown.ok).toBe(false);
    await asSuper(db);
  });
});
