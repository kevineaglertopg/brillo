/** Support conversations: the bot answers what has a fixed answer, people get the rest. */
import { DomainError, URGENT_TOPICS, supportReply } from '@/core';
import { COMUNAS } from '@/lib/comunas';
import { asService, isMissingTable, type Sql } from '@/lib/db/sql';
import { makeI18n, type Lang } from '@/lib/i18n';
import { STATUS_TEXT } from '@/lib/status-text';
import { loadSettings, staffIds, type Deps } from './bookings';
import { requireRole } from './roles';
import { formatChile } from './time';

const DAILY_LIMIT = 40;

export async function askSupport(deps: Deps, userId: string, raw: string, lang: Lang) {
  const text = raw.trim();
  if (text.length < 2 || text.length > 1000) throw new DomainError('Escribe tu consulta (hasta 1.000 caracteres)', 'invalid_input');
  return asService(deps.sql, async (tx) => {
    const role = (await requireRole(tx, userId, ['client', 'cleaner'])) as 'client' | 'cleaner';
    const [{ n }] = await tx.query<{ n: number }>(
      `select count(*)::int n from public.support_messages m join public.support_tickets t on t.id = m.ticket_id where t.user_id = $1 and m.author = 'user' and m.created_at > now() - interval '1 day'`, [userId]);
    if (n >= DAILY_LIMIT) throw new DomainError('Llegaste al máximo de mensajes por hoy. Una persona de Naki revisará tu conversación.', 'invalid_state');
    const [t] = await tx.query<{ id: string; status: string }>(
      `insert into public.support_tickets (user_id) values ($1)
       on conflict (user_id) where status <> 'closed' do update set updated_at = now() returning id, status`, [userId]);
    const say = (author: 'user' | 'bot', body: string) =>
      tx.query('insert into public.support_messages (ticket_id, author, author_id, body) values ($1,$2,$3,$4)', [t.id, author, author === 'user' ? userId : null, body]);
    await say('user', text);
    const [{ full_name: name }] = await tx.query<{ full_name: string }>('select full_name from public.profiles where id = $1', [userId]);
    const tellStaff = async (urgent: boolean) => {
      for (const s of await staffIds(tx))
        await tx.query('insert into public.notifications (user_id, text) values ($1, $2)', [s, `${urgent ? 'URGENTE: ' : ''}${name || 'Alguien'} espera respuesta de Soporte.`]);
    };
    // once a person is involved, the bot stays out
    if (t.status !== 'bot') {
      await tx.query(`update public.support_tickets set status = 'open', updated_at = now() where id = $1`, [t.id]);
      if (t.status === 'answered') await tellStaff(false);
      return { escalated: true };
    }
    const reply = supportReply(text, { role, lang, settings: await loadSettings(tx), areas: COMUNAS, ...(await facts(tx, userId, role, lang)) });
    await say('bot', reply.text);
    await tx.query('update public.support_tickets set status = $2, topic = $3, updated_at = now() where id = $1', [t.id, reply.escalate ? 'open' : 'bot', reply.topic]);
    if (reply.escalate) await tellStaff(URGENT_TOPICS.includes(reply.topic));
    return { escalated: reply.escalate };
  });
}

/** The person's own data that answers may quote. */
async function facts(tx: Sql, userId: string, role: 'client' | 'cleaner', lang: Lang) {
  const { t, locale } = makeI18n(lang);
  const [b] = await tx.query<{ code: string; starts_at: string; status: keyof typeof STATUS_TEXT; payment_state: string }>(
    `select code, starts_at, status, payment_state from public.bookings where ${role === 'client' ? 'client_id' : 'cleaner_id'} = $1
        and status in ('open', 'requested', 'accepted', 'in_progress') and starts_at > now() - interval '6 hours'
        ${role === 'cleaner' ? `and payment_state <> 'pending'` : ''} order by starts_at limit 1`, [userId]);
  const next = b ? { code: b.code, when: formatChile(b.starts_at, undefined, locale), status: b.payment_state === 'pending' ? t('falta pagar', 'payment due') : t(...STATUS_TEXT[b.status]).toLowerCase() } : null;
  if (role === 'client') return { next };
  const [p] = await tx.query<{ owed: number; has: boolean }>(
    `select (select coalesce(sum(amount),0)::int from public.payment_ops where op = 'payout' and status in ('pending', 'sending') and recipient_id = $1) owed,
            exists (select 1 from public.payout_accounts where user_id = $1) has`, [userId]);
  return { next, pendingPayout: p.owed, hasAccount: p.has };
}

export interface TicketMessage { id: string; author: 'user' | 'bot' | 'staff'; body: string; created_at: string }
export interface Ticket { id: string; status: string; topic: string; name: string; role: string; updated_at: string; messages: TicketMessage[] }

const withMessages = async (tx: Sql, tickets: Omit<Ticket, 'messages'>[]): Promise<Ticket[]> => {
  if (!tickets.length) return [];
  const rows = await tx.query<TicketMessage & { ticket_id: string }>('select * from public.support_messages where ticket_id = any($1::uuid[]) order by id', [tickets.map((t) => t.id)]);
  return tickets.map((t) => ({ ...t, messages: rows.filter((m) => m.ticket_id === t.id) }));
};
const TICKETS = `select t.id, t.status, t.topic, t.updated_at, p.full_name name, p.role from public.support_tickets t join public.profiles p on p.id = t.user_id`;

/** undefined: the feature's tables don't exist yet. */
export async function myTicket(sql: Sql, userId: string): Promise<Ticket | null | undefined> {
  try {
    return await asService(sql, async (tx) => (await withMessages(tx, await tx.query(`${TICKETS} where t.user_id = $1 and t.status <> 'closed'`, [userId])))[0] ?? null);
  } catch (e) {
    if (isMissingTable(e)) return undefined;
    throw e;
  }
}

/** Conversations waiting for a person, safety first. Callers check the role. */
export async function ticketQueue(sql: Sql): Promise<Ticket[] | undefined> {
  try {
    return await asService(sql, async (tx) => withMessages(tx, await tx.query(`${TICKETS} where t.status = 'open' order by (t.topic = any($1::text[])) desc, t.updated_at limit 50`, [[...URGENT_TOPICS]])));
  } catch (e) {
    if (isMissingTable(e)) return undefined;
    throw e;
  }
}

export async function answerTicket(deps: Deps, staffId: string, ticketId: string, raw: string, close: boolean) {
  const body = raw.trim();
  if (!body && !close) throw new DomainError('Escribe una respuesta', 'invalid_input');
  if (body.length > 2000) throw new DomainError('Mensaje inválido', 'invalid_input');
  await asService(deps.sql, async (tx) => {
    await requireRole(tx, staffId, ['support', 'admin'], 'Solo Soporte puede responder');
    const [t] = await tx.query<{ user_id: string }>(`update public.support_tickets set status = $2, updated_at = now() where id = $1 and status <> 'closed' returning user_id`, [ticketId, close ? 'closed' : 'answered']);
    if (!t) throw new DomainError('Esa conversación ya está cerrada', 'invalid_state');
    if (!body) return;
    await tx.query(`insert into public.support_messages (ticket_id, author, author_id, body) values ($1, 'staff', $2, $3)`, [ticketId, staffId, body]);
    await tx.query('insert into public.notifications (user_id, text) values ($1, $2)', [t.user_id, `Soporte respondió tu consulta: ${body.slice(0, 400)}`]);
  });
}

/** The person has what they needed: the next question starts fresh with the bot. */
export async function closeMyTicket(deps: Deps, userId: string) {
  await asService(deps.sql, (tx) => tx.query(`update public.support_tickets set status = 'closed', updated_at = now() where user_id = $1 and status <> 'closed'`, [userId]));
}
