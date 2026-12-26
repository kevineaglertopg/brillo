import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { asSuper, asUser, createDb, pgliteSql, signUp, type Db } from './harness';
import { CONDUCT_VERSION } from '../../src/core/conduct';
import { hasEnglish } from '../../src/lib/i18n/dict';
import { MockProvider } from '../../src/lib/payments/mock';
import { SimulatedPayouts, getPayoutProvider, type PayoutProvider } from '../../src/lib/payouts';
import { queueAlerts, savePrefs, sendQueued } from '../../src/lib/services/alerts';
import { automationOverview, automationTick } from '../../src/lib/services/automation';
import { addPhoto, authorizePayment, createBooking, markPayoutsPaid, performAction, setTaskDone, type Deps } from '../../src/lib/services/bookings';
import { answerTicket, askSupport, closeMyTicket, myTicket, ticketQueue } from '../../src/lib/services/helpdesk';
import { approvePayouts, payoutLines, resolveTransfer, savePayoutAccount, sendTransfers } from '../../src/lib/services/payouts';
import { advanceReplacements, declineOffer, myOffers } from '../../src/lib/services/replacements';
import { closeMonth, issueReceipts, monthTotals, periodOf, previousPeriod, saveAccountant, sendReportNow } from '../../src/lib/services/tax';
import { chileToUtc } from '../../src/lib/services/time';

let db: Db;
let deps: Deps;
let clock = Date.now();
let host: string, admin: string, support: string, prop: string;
const k: string[] = [];

const inDays = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date(Date.now() + n * 864e5));
const q = async <T = any>(sql: string, p: unknown[] = []) => { await asSuper(db); return (await db.query<T>(sql, p)).rows; };
const texts = async (user: string) => (await q<{ text: string }>('select text from public.notifications where user_id = $1 order by id', [user])).map((r) => r.text);

async function paidJob(day: number) {
  clock = Date.now();
  const b = await createBooking(deps, host, { propertyId: prop, date: inDays(day), time: '11:00', type: 'turnover' });
  await authorizePayment(deps, host, b.id);
  return b;
}
async function completeJob(day: number, who: string, refundPct = 0) {
  const b = await paidJob(day);
  await performAction(deps, who, b.id, { type: 'accept' });
  clock = chileToUtc(inDays(day), '11:00').getTime();
  await addPhoto(deps, who, b.id, 'before', `${b.id}/a.jpg`);
  await performAction(deps, who, b.id, { type: 'check_in' });
  for (const t of await q<{ id: string }>('select id from public.booking_tasks where booking_id = $1', [b.id])) await setTaskDone(deps, who, b.id, t.id, true);
  await addPhoto(deps, who, b.id, 'after', `${b.id}/b.jpg`);
  await performAction(deps, who, b.id, { type: 'submit' });
  if (refundPct) {
    await performAction(deps, host, b.id, { type: 'open_dispute', reason: 'quality', detail: 'Quedó polvo en todas partes', refundPct });
    await performAction(deps, who, b.id, { type: 'accept_proposal' });
  } else await performAction(deps, host, b.id, { type: 'approve' });
  clock = Date.now();
  return b;
}

beforeAll(async () => {
  db = await createDb();
  const mock = new MockProvider();
  deps = { sql: pgliteSql(db), payments: mock, providers: { mock }, now: () => new Date(clock) };
  host = await signUp(db, 'host@x.cl', { role: 'client', full_name: 'Sofía' });
  admin = await signUp(db, 'adm@x.cl', { full_name: 'Admin' });
  support = await signUp(db, 'sup@x.cl', { full_name: 'Laura' });
  await q(`update public.profiles set role = 'admin' where id = $1`, [admin]);
  await q(`update public.profiles set role = 'support' where id = $1`, [support]);
  for (const [i, name] of ['Marta', 'Camila', 'Diego'].entries()) {
    k[i] = await signUp(db, `k${i}@x.cl`, { role: 'cleaner', full_name: name });
    await q(`update public.cleaner_profiles set verification_status = 'verified', conduct_version = $2, comunas = '{Providencia}', rating_avg = $3 where user_id = $1`, [k[i], CONDUCT_VERSION, 5 - i]);
  }
  await asUser(db, host);
  prop = (await db.query<{ id: string }>(`insert into public.properties (owner_id, name, comuna, sqm, beds, baths) values ($1, 'Depto', 'Providencia', 55, 1, 1) returning id`, [host])).rows[0].id;
  await db.query(`insert into public.property_access (property_id, address) values ($1, 'Av. 1')`, [prop]);
  await asSuper(db);
});
beforeEach(() => { clock = Date.now(); });

describe('payouts', () => {
  const account = { bank: 'BancoEstado' as const, accountType: 'vista' as const, accountNumber: '12.345.678' };

  it('needs a RUT, belongs to cleaners and is never readable from the browser role', async () => {
    await expect(savePayoutAccount(deps, k[0], account)).rejects.toThrow(/RUT/);
    await q(`update public.profile_private set rut = '12345678-5' where user_id = $1`, [k[0]]);
    await savePayoutAccount(deps, k[0], account);
    await expect(savePayoutAccount(deps, host, account)).rejects.toThrow(/limpiadores/);
    await expect(savePayoutAccount(deps, k[0], { ...account, accountNumber: 'abc' })).rejects.toThrow();
    await asUser(db, k[0]);
    for (const t of ['payout_accounts', 'payout_transfers', 'support_messages', 'tax_documents', 'outbound_messages', 'automation_config'])
      await expect(db.query(`select * from public.${t}`)).rejects.toThrow(/permission denied/);
    await asSuper(db);
  });

  it('pays each person once with a single approval', async () => {
    const a = await completeJob(2, k[0]);
    const b = await completeJob(3, k[0]);
    await completeJob(4, k[1]);
    const lines = await payoutLines(deps);
    const marta = lines.find((l) => l.name === 'Marta')!;
    expect(marta).toMatchObject({ blocked: null, codes: [a.code, b.code] });
    expect(lines.find((l) => l.name === 'Camila')!.blocked).toBe('rut');
    await expect(approvePayouts(deps, support, marta.opIds)).rejects.toThrow(/administradores/);
    await expect(approvePayouts(deps, admin, lines.flatMap((l) => l.opIds))).rejects.toThrow(/Camila/);
    expect((await payoutLines(deps)).length).toBe(2); // nothing was sent

    expect(await approvePayouts(deps, admin, marta.opIds)).toMatchObject({ paid: 1, failed: 0, total: marta.total });
    await expect(approvePayouts(deps, admin, marta.opIds)).rejects.toThrow(/ya se enviaron/);
    expect(await markPayoutsPaid(deps, admin, marta.opIds, 'x')).toBe(0);
    const [t] = await q('select * from public.payout_transfers');
    expect(t).toMatchObject({ amount: marta.total, status: 'succeeded' });
    expect(t.account.number).toBe('•••• 5678');
    expect((await texts(k[0])).filter((x) => x.startsWith('Te transferimos'))).toHaveLength(1);
  });

  it('puts a rejected transfer back on the list and flags a changed account', async () => {
    await q(`update public.profile_private set rut = '11111111-1' where user_id = $1`, [k[1]]);
    await savePayoutAccount(deps, k[1], { ...account, accountNumber: '900010000' });
    const line = async () => (await payoutLines(deps)).find((l) => l.name === 'Camila');
    expect(await approvePayouts(deps, admin, (await line())!.opIds)).toMatchObject({ paid: 0, failed: 1 });
    expect((await line())!.total).toBeGreaterThan(0);
    const told = (await texts(admin)).find((x) => x.startsWith('No salió'))!;
    expect(hasEnglish(told)).toBe(true);
    await savePayoutAccount(deps, k[1], { ...account, accountNumber: '777' + '12345' });
    expect((await line())!.accountChanged).toBe(true);
  });

  it('never offers a transfer with no clear answer for payment again until someone checks', async () => {
    const lost: PayoutProvider = { name: 'simulado', simulated: true, send: async () => { throw new Error('timeout'); } };
    const ops = (await payoutLines(deps)).find((l) => l.name === 'Camila')!.opIds;
    await approvePayouts(deps, admin, ops, lost);
    expect(await payoutLines(deps)).toEqual([]);
    for (let i = 0; i < 8; i++) {
      await q(`update public.payout_transfers set updated_at = now() - interval '1 hour' where status = 'pending'`);
      await sendTransfers(deps, lost);
    }
    const [t] = await q(`select id, attempts from public.payout_transfers where status = 'review'`);
    expect(t.attempts).toBe(8);
    expect(await payoutLines(deps)).toEqual([]);
    await resolveTransfer(deps, admin, t.id, false);
    expect(await payoutLines(deps)).toHaveLength(1);
    await expect(resolveTransfer(deps, admin, t.id, true)).rejects.toThrow(/resuelta/);
  });

  it('does not simulate once payments are real', async () => {
    expect(getPayoutProvider('mercadopago')).toBeNull();
    expect(getPayoutProvider('mock')).toBeInstanceOf(SimulatedPayouts);
    const real = { ...deps, payments: Object.assign(Object.create(deps.payments), { name: 'mercadopago' }) };
    await expect(approvePayouts(real, admin, ops0)).rejects.toThrow(/servicio de transferencias/);
    expect(await issueReceipts(real)).toBe(0);
  });
  const ops0 = ['00000000-0000-0000-0000-000000000000'];
});

describe('receipts', () => {
  it('issues two per cleaning, once, and lowers them with a partial refund', async () => {
    const r = await completeJob(6, k[0], 50);
    expect(await issueReceipts(deps)).toBe(8);
    expect(await issueReceipts(deps)).toBe(0);
    const docs = await q(`select concept, total, net, iva, folio from public.tax_documents where booking_id = $1 order by concept desc`, [r.id]);
    const [row] = await q('select price from public.bookings where id = $1', [r.id]);
    expect(docs[1].concept).toBe('cleaner_commission');
    expect(Math.abs(docs[0].total - row.price.fee / 2)).toBeLessThanOrEqual(1); // rounding of the refund
    expect(docs[0].net + docs[0].iva).toBe(docs[0].total);
    expect(docs[0].folio).toMatch(/^SIM-/);
    const [led] = await q(`select sum(amount)::int n from public.ledger_entries where type = 'platform_revenue'`);
    const totals = await deps.sql.transaction((tx) => monthTotals(tx, periodOf(new Date(clock))));
    expect(Math.abs(totals.total - led.n)).toBeLessThanOrEqual(1);
  });

  it('closes each month once and writes to the accountant', async () => {
    const period = periodOf(new Date(clock));
    const [y, m] = period.split('-').map(Number);
    clock = Date.UTC(y, m, 2, 15); // the 2nd of next month
    expect(previousPeriod(periodOf(new Date(clock)))).toBe(period);
    expect(await closeMonth(deps)).toBe(false); // no accountant yet
    await expect(sendReportNow(deps, admin)).rejects.toThrow(/contador/);
    await expect(saveAccountant(deps, support, 'c@x.cl')).rejects.toThrow();
    await saveAccountant(deps, admin, 'c@x.cl');
    expect(await closeMonth(deps)).toBe(true);
    expect(await closeMonth(deps)).toBe(false);
    const mails = await q(`select * from public.outbound_messages where recipient = 'c@x.cl'`);
    expect(mails).toHaveLength(1);
    expect(mails[0].body).toMatch(/^SIMULACIÓN/);
  });
});

describe('replacements', () => {
  it('asks one person at a time, best match first, and tells everyone at the end', async () => {
    const b = await paidJob(3);
    await performAction(deps, k[2], b.id, { type: 'accept' });
    await performAction(deps, k[2], b.id, { type: 'cancel' });
    // Marta has worked for this host the most
    const [o1] = await myOffers(deps.sql, k[0], new Date(clock));
    expect(o1.code).toBe(b.code);
    expect(await myOffers(deps.sql, k[1], new Date(clock))).toEqual([]);
    const offer = (await texts(k[0])).at(-1)!;
    expect(offer).toMatch(/^Te ofrecemos primero/);
    expect(hasEnglish(offer)).toBe(true);

    await expect(declineOffer(deps, k[1], o1.id)).rejects.toThrow(/vigente/);
    await declineOffer(deps, k[0], o1.id);
    expect(await myOffers(deps.sql, k[1], new Date(clock))).toHaveLength(1);

    const before = (await texts(k[2])).length;
    clock += 61 * 60e3; // Camila does not answer; nobody else is left
    await advanceReplacements(deps);
    expect((await texts(k[1])).at(-1)).toMatch(/^Nuevo trabajo disponible/);
    expect((await texts(k[2])).length).toBe(before + 1);
    expect(await advanceReplacements(deps)).toBe(0);

    await performAction(deps, k[1], b.id, { type: 'accept' });
    expect((await q('select status, cleaner_id from public.bookings where id = $1', [b.id]))[0]).toEqual({ status: 'accepted', cleaner_id: k[1] });
  });

  it('never offers a job to someone who left it with an incident', async () => {
    const b = await paidJob(12);
    await performAction(deps, k[2], b.id, { type: 'accept' });
    await q(`insert into public.cleaner_incidents (cleaner_id, booking_id, kind) values ($1, $3, 'late_cancel'), ($2, $3, 'late_cancel')`, [k[0], k[1], b.id]);
    const before = [await texts(k[0]), await texts(k[1])].map((x) => x.length);
    await performAction(deps, k[2], b.id, { type: 'cancel' });
    expect(await q(`select 1 from public.replacement_offers where booking_id = $1 and status = 'offered'`, [b.id])).toEqual([]);
    expect([await texts(k[0]), await texts(k[1])].map((x) => x.length)).toEqual(before);
    await q('delete from public.cleaner_incidents where booking_id = $1', [b.id]);
  });

  it('records who took it, also when someone else was faster, and survives a second cancellation', async () => {
    const b = await paidJob(8);
    await performAction(deps, k[0], b.id, { type: 'accept' });
    await performAction(deps, k[0], b.id, { type: 'cancel' }); // offered to Camila
    await performAction(deps, k[2], b.id, { type: 'accept' }); // Diego takes it from the open list
    await performAction(deps, k[2], b.id, { type: 'cancel' }); // before the scheduled run
    const rows = await q('select status from public.replacement_offers where booking_id = $1', [b.id]);
    expect(rows.filter((r) => r.status === 'offered')).toHaveLength(0); // everyone was already asked
    const c = await paidJob(9);
    await performAction(deps, k[0], c.id, { type: 'accept' });
    await performAction(deps, k[0], c.id, { type: 'cancel' });
    await performAction(deps, k[1], c.id, { type: 'accept' });
    await advanceReplacements(deps);
    expect(await q(`select status from public.replacement_offers where booking_id = $1 and cleaner_id = $2`, [c.id, k[1]])).toEqual([{ status: 'accepted' }]);
  });
});

describe('alerts', () => {
  it('sends what was not read, and WhatsApp only when urgent and accepted', async () => {
    await q('update public.notifications set dispatched_at = now() where dispatched_at is null');
    await q(`update public.outbound_messages set status = 'simulated'`);
    await expect(savePrefs(deps, host, { email: true, whatsapp: true, phone: '123', lang: 'en' })).rejects.toThrow(/celular/);
    await savePrefs(deps, host, { email: true, whatsapp: true, phone: '9 5555 0003', lang: 'en' });
    const add = (u: string, t: string, read = false) => q('insert into public.notifications (user_id, text, read_at) values ($1, $2, $3)', [u, t, read ? new Date().toISOString() : null]);
    await add(host, 'Último aviso: paga la limpieza R-1 antes del 22-12 o liberaremos la fecha.');
    await add(host, 'Tu limpieza fue confirmada.');
    await add(host, 'Tu limpieza fue confirmada.', true);
    await add(k[0], 'Turno urgente en Providencia (R-1) con bono de 5.000 CLP.'); // never accepted WhatsApp
    expect(await queueAlerts(deps)).toBe(4);
    expect(await queueAlerts(deps)).toBe(0);
    const seen: string[] = [];
    await sendQueued(deps, async (m) => { seen.push(`${m.channel} ${m.recipient}`); if (m.channel === 'whatsapp') { expect(m.body).toMatch(/Last reminder|Final|pay/i); throw new Error('caído'); } return { status: 'sent', ref: '1' }; });
    expect(seen.sort()).toEqual(['email host@x.cl', 'email host@x.cl', 'email k0@x.cl', 'whatsapp +56955550003']);
    expect((await q(`select status from public.outbound_messages where channel = 'whatsapp'`))[0].status).toBe('queued'); // retried later
  });
});

describe('support', () => {
  it('tells staff at once when someone is waiting at a door', async () => {
    await askSupport(deps, k[2], 'No me abren la puerta', 'es');
    expect((await texts(support)).at(-1)).toBe('URGENTE: Diego espera respuesta de Soporte.');
    expect((await ticketQueue(deps.sql))![0].topic).toBe('access');
    await closeMyTicket(deps, k[2]);
  });

  it('answers alone what it can and hands the rest to a person', async () => {
    expect(await askSupport(deps, k[0], '¿Cuándo me pagan?', 'es')).toEqual({ escalated: false });
    expect((await myTicket(deps.sql, k[0]))!.messages.map((m) => m.author)).toEqual(['user', 'bot']);
    expect(await ticketQueue(deps.sql)).toEqual([]);
    await askSupport(deps, k[0], 'Se me rompió un vaso', 'es');
    const [t] = (await ticketQueue(deps.sql))!;
    expect(t.name).toBe('Marta');
    await askSupport(deps, k[0], '¿Cuándo me pagan?', 'es'); // the bot stays out now
    expect((await myTicket(deps.sql, k[0]))!.messages.filter((m) => m.author === 'bot')).toHaveLength(2);
    await expect(answerTicket(deps, host, t.id, 'hola', false)).rejects.toThrow(/Soporte/);
    await answerTicket(deps, support, t.id, 'Lo vemos.', false);
    expect((await texts(k[0])).at(-1)).toBe('Soporte respondió tu consulta: Lo vemos.');
    await closeMyTicket(deps, k[0]);
    expect(await myTicket(deps.sql, k[0])).toBeNull();
    await expect(askSupport(deps, admin, 'hola', 'es')).rejects.toThrow();
  });
});

describe('scheduled run', () => {
  it('runs every step, and does nothing before the migration exists', async () => {
    const r = await automationTick(deps);
    expect(Object.values(r!)).not.toContain('error');
    expect((await automationOverview(deps))!.sent.email).toBeGreaterThan(0);
    await q('alter table public.payout_batches rename to x1');
    expect(await automationTick(deps)).toBeNull();
    await q('alter table public.x1 rename to payout_batches');
  });
});
