/** Sample data for trying the automation on the demo site. Touches the seeded demo accounts only. */
import { asService } from '@/lib/db/sql';
import { DEMO_EMAILS } from '@/lib/demo-users';
import { automationTick } from './automation';
import type { Deps } from './bookings';
import { askSupport } from './helpdesk';

export async function loadAutomationSample(deps: Deps) {
  const ids = await asService(deps.sql, async (tx) => {
    const rows = await tx.query<{ id: string; email: string }>('select id, email from public.user_directory where email = any($1::text[])', [DEMO_EMAILS]);
    const by = Object.fromEntries(rows.map((r) => [r.email, r.id]));
    const people = [
      ['marta@demo.cl', '12345678-5', '+56955550001', 'BancoEstado', 'vista', '12345678'],
      ['camila@demo.cl', '11111111-1', '+56955550002', 'Banco de Chile', 'corriente', '900123450000'],
    ];
    for (const [email, rut, phone, bank, type, number] of people) {
      const id = by[email];
      if (!id) continue;
      await tx.query('update public.profile_private set phone = $2 where user_id = $1', [id, phone]);
      await tx.query('update public.profile_private set rut = $2 where user_id = $1 and rut is null and not exists (select 1 from public.profile_private where upper(rut) = $2)', [id, rut]);
      await tx.query('insert into public.payout_accounts (user_id, bank, account_type, account_number) values ($1,$2,$3,$4) on conflict do nothing', [id, bank, type, number]);
    }
    for (const email of ['anfitriona@demo.cl', 'marta@demo.cl', 'camila@demo.cl'])
      if (by[email]) await tx.query('insert into public.notification_prefs (user_id, whatsapp) values ($1, true) on conflict do nothing', [by[email]]);
    if (by['anfitriona@demo.cl']) await tx.query('update public.profile_private set phone = $2 where user_id = $1 and phone is null', [by['anfitriona@demo.cl'], '+56955550003']);
    const asked = await tx.query<{ user_id: string }>('select user_id from public.support_tickets where user_id = any($1::uuid[])', [Object.values(by)]);
    return { by, asked: asked.map((a) => a.user_id) };
  });
  for (const [email, question] of [['anfitriona@demo.cl', '¿Hasta cuándo puedo cancelar sin pagar?'], ['administrador@demo.cl', 'Se rompió un florero en la última limpieza, ¿quién responde?']]) {
    const id = ids.by[email];
    if (id && !ids.asked.includes(id)) await askSupport(deps, id, question, 'es');
  }
  return automationTick(deps);
}
