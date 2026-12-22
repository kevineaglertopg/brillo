/** The scheduled run of the daily automation, and what its admin page shows. */
import { asService, isMissingTable } from '@/lib/db/sql';
import { queueAlerts, sendQueued } from './alerts';
import type { Deps } from './bookings';
import { sendTransfers } from './payouts';
import { advanceReplacements } from './replacements';
import { closeMonth, issueReceipts, monthDocuments, monthTotals, periodOf } from './tax';

const STEPS: [string, (d: Deps) => Promise<unknown>][] = [
  ['transfers', (d) => sendTransfers(d)],
  ['replacements', advanceReplacements],
  ['receipts', (d) => issueReceipts(d)],
  ['month', closeMonth],
  // last: the steps above create notifications
  ['alerts', queueAlerts],
  ['messages', (d) => sendQueued(d)],
];

/** Every step runs on its own: a problem with receipts must not stop someone's transfer. */
export async function automationTick(deps: Deps) {
  const out: Record<string, unknown> = {};
  for (const [name, run] of STEPS)
    try {
      out[name] = await run(deps);
    } catch (e) {
      if (isMissingTable(e)) return null;
      console.error('automation', name, e);
      out[name] = 'error';
    }
  return out;
}

/** null: the tables don't exist yet. Callers check that the reader is an admin. */
export async function automationOverview(deps: Deps) {
  const period = periodOf(deps.now ? deps.now() : new Date());
  try {
    return await asService(deps.sql, async (tx) => {
      const transfers = await tx.query<{ id: string; name: string; amount: number; status: string; provider_ref: string | null; last_error: string | null; account: { bank: string; number: string }; updated_at: string }>(
        `select t.id, p.full_name name, t.amount, t.status, t.provider_ref, t.last_error, t.account, t.updated_at from public.payout_transfers t join public.profiles p on p.id = t.recipient_id
          order by (t.status in ('review', 'pending')) desc, t.created_at desc limit 12`);
      const messages = await tx.query<{ id: string; channel: string; recipient: string; name: string | null; subject: string; body: string; status: string; updated_at: string }>(
        `select m.id, m.channel, m.recipient, p.full_name name, m.subject, m.body, m.status, m.updated_at from public.outbound_messages m left join public.profiles p on p.id = m.user_id order by m.id desc limit 12`);
      const [sent] = await tx.query<{ email: number; whatsapp: number; failed: number }>(
        `select count(*) filter (where channel = 'email')::int email, count(*) filter (where channel = 'whatsapp')::int whatsapp, count(*) filter (where status = 'failed')::int failed
           from public.outbound_messages where created_at > now() - interval '30 days'`);
      const offers = await tx.query<{ id: string; booking_id: string; code: string; name: string; position: number; status: string; expires_at: string }>(
        `select o.id, o.booking_id, b.code, p.full_name name, o.position, o.status, o.expires_at from public.replacement_offers o
           join public.bookings b on b.id = o.booking_id join public.profiles p on p.id = o.cleaner_id where o.position > 0 order by o.created_at desc limit 12`);
      const [config] = await tx.query<{ accountant_email: string | null }>('select accountant_email from public.automation_config where id = 1');
      const [bot] = await tx.query<{ total: number; solved: number; waiting: number }>(
        `select count(*)::int total, count(*) filter (where not exists (select 1 from public.support_messages m where m.ticket_id = t.id and m.author = 'staff') and status in ('bot', 'closed'))::int solved,
                count(*) filter (where status = 'open')::int waiting from public.support_tickets t where created_at > now() - interval '30 days'`);
      const [todo] = await tx.query<{ cases: number; cleaners: number; reports: number }>(
        `select (select count(*)::int from public.bookings where status = 'disputed' and (dispute->>'escalated')::boolean) cases,
                (select count(*)::int from public.cleaner_profiles where verification_status = 'in_review') cleaners,
                (select count(*)::int from public.incident_reports where status = 'open') reports`);
      return { period, transfers, messages, sent, offers, accountant: config?.accountant_email ?? null, month: await monthTotals(tx, period), documents: (await monthDocuments(tx, period)).slice(-8).reverse(), bot, todo };
    });
  } catch (e) {
    if (isMissingTable(e)) return null;
    throw e;
  }
}
