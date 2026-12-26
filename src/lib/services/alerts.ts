/**
 * Turns in-app notifications into emails and WhatsApp messages. What someone already read in the
 * app is not sent again. WhatsApp is only for urgent texts and only with the person's consent.
 */
import { DomainError, alertLevel, chileanMobile } from '@/core';
import { asService, isMissingTable, type Sql } from '@/lib/db/sql';
import { makeI18n, type Lang } from '@/lib/i18n';
import { sendMessage, type Sender } from '@/lib/messaging';
import type { Deps } from './bookings';

const SITE = () => process.env.NEXT_PUBLIC_SITE_URL ?? 'https://naki.cl';
const MAX_ATTEMPTS = 5;

export async function savePrefs(deps: Deps, userId: string, p: { email: boolean; whatsapp: boolean; phone: string; lang: Lang }) {
  const mobile = chileanMobile(p.phone);
  if (p.whatsapp && !mobile) throw new DomainError('Para recibir WhatsApp escribe un celular chileno, por ejemplo +56 9 1234 5678', 'invalid_input');
  if (p.phone.length > 30) throw new DomainError('Revisa el teléfono', 'invalid_input');
  await asService(deps.sql, async (tx) => {
    await tx.query(
      `insert into public.notification_prefs (user_id, email, whatsapp, lang) values ($1,$2,$3,$4)
       on conflict (user_id) do update set email = excluded.email, whatsapp = excluded.whatsapp, lang = excluded.lang, updated_at = now()`,
      [userId, p.email, p.whatsapp, p.lang]);
    if (p.phone) await tx.query('update public.profile_private set phone = $2 where user_id = $1', [userId, mobile ?? p.phone]);
  });
}

/** null: the feature's tables don't exist yet. */
export async function prefsFor(sql: Sql, userId: string) {
  try {
    const [r] = await asService(sql, (tx) => tx.query<{ email: boolean; whatsapp: boolean; phone: string | null }>(
      `select coalesce(n.email, true) email, coalesce(n.whatsapp, false) whatsapp, pp.phone
         from public.profiles p left join public.notification_prefs n on n.user_id = p.id left join public.profile_private pp on pp.user_id = p.id where p.id = $1`, [userId]));
    return r ?? null;
  } catch (e) {
    if (isMissingTable(e)) return null;
    throw e;
  }
}

/** Writes the messages for new notifications. Anything older than a day is no longer news. */
export function queueAlerts(deps: Deps) {
  return asService(deps.sql, async (tx) => {
    const rows = await tx.query<{ id: string; user_id: string; booking_id: string | null; text: string; skip: boolean; email_on: boolean; whatsapp_on: boolean; lang: Lang; email: string; phone: string | null }>(
      `with fresh as (
         update public.notifications n set dispatched_at = now()
          where n.id in (select id from public.notifications where dispatched_at is null order by id limit 300 for update skip locked)
          returning n.id, n.user_id, n.booking_id, n.text, (n.read_at is not null or n.created_at < now() - interval '1 day') skip)
       select f.*, coalesce(p.email, true) email_on, coalesce(p.whatsapp, false) whatsapp_on, coalesce(p.lang, 'es') lang, u.email, pp.phone
         from fresh f join public.user_directory u on u.id = f.user_id
         left join public.notification_prefs p on p.user_id = f.user_id left join public.profile_private pp on pp.user_id = f.user_id`);
    let queued = 0;
    for (const r of rows) {
      const level = alertLevel(r.text);
      if (r.skip || level === 'silent') continue;
      const { t, tr } = makeI18n(r.lang);
      const text = tr(r.text);
      const link = `${SITE()}${r.booking_id ? `/app/reservas/${r.booking_id}` : '/app/notificaciones'}`;
      const add = (channel: 'email' | 'whatsapp', to: string, subject: string, body: string) =>
        tx.query(`insert into public.outbound_messages (notification_id, user_id, channel, recipient, subject, body) values ($1,$2,$3,$4,$5,$6) on conflict do nothing`, [r.id, r.user_id, channel, to, subject, body]);
      const mobile = chileanMobile(r.phone);
      if (r.email_on && r.email) {
        const first = text.split(/(?<=[.!?])\s/)[0];
        await add('email', r.email, `Naki: ${first.length > 90 ? `${first.slice(0, 87)}…` : first}`,
          `${text}\n\n${t('Ver en Naki', 'Open in Naki')}: ${link}\n\n${t('Puedes cambiar tus avisos en Notificaciones, dentro de la app.', 'You can change your alerts under Notifications in the app.')}`);
        queued++;
      }
      if (level === 'urgent' && r.whatsapp_on && mobile) {
        await add('whatsapp', mobile, '', `Naki: ${text} ${link}`);
        queued++;
      }
    }
    return queued;
  });
}

export async function sendQueued(deps: Deps, send: Sender = sendMessage) {
  const due = await asService(deps.sql, (tx) =>
    tx.query<{ id: string; channel: 'email' | 'whatsapp'; recipient: string; subject: string; body: string; attempts: number }>(
      `update public.outbound_messages set attempts = attempts + 1, updated_at = now()
        where id in (select id from public.outbound_messages where status = 'queued' and (attempts = 0 or updated_at < now() - interval '4 minutes') order by id limit 60 for update skip locked)
        returning id, channel, recipient, subject, body, attempts`));
  const out = { sent: 0, failed: 0 };
  // a few at a time: the whole scheduled run has 25 seconds
  for (let i = 0; i < due.length; i += 5)
    await Promise.all(due.slice(i, i + 5).map(async (m) => {
      let status = 'queued', ref: string | null = null, error: string | null = null;
      try {
        ({ status, ref } = await send({ ...m, id: String(m.id) }));
        out.sent++;
      } catch (e) {
        error = (e as Error).message.slice(0, 300);
        if (m.attempts >= MAX_ATTEMPTS) status = 'failed';
        out.failed++;
      }
      await asService(deps.sql, (tx) => tx.query('update public.outbound_messages set status = $2, provider_ref = $3, last_error = $4, updated_at = now() where id = $1', [m.id, status, ref, error]));
    }));
  return out;
}
