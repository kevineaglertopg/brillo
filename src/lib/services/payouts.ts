/**
 * Cleaner payouts in one approval. An admin approves the day's list; each person gets one
 * transfer for everything they are owed. Money instructions are recorded before they are sent,
 * and an approved payout leaves the "pending" list at once, so it can't be paid twice.
 */
import { z } from 'zod';
import { ACCOUNT_CHANGE_WATCH_HOURS, ACCOUNT_TYPES, BANKS, DomainError, formatCLP, maskAccount } from '@/core';
import { asService, isMissingTable, type Sql } from '@/lib/db/sql';
import { getPayoutProvider, type PayoutProvider } from '@/lib/payouts';
import { audit, staffIds, type Deps } from './bookings';
import { requireRole } from './roles';

const nowOf = (d: Deps) => (d.now ? d.now() : new Date());

export const PayoutAccountInput = z.object({
  bank: z.enum(BANKS),
  accountType: z.enum(Object.keys(ACCOUNT_TYPES) as ['corriente', 'vista']),
  accountNumber: z.string().transform((s) => s.replace(/[\s.-]/g, '')).pipe(z.string().regex(/^\d{4,20}$/, 'número de cuenta')),
});

export async function savePayoutAccount(deps: Deps, userId: string, raw: z.input<typeof PayoutAccountInput>) {
  const a = PayoutAccountInput.parse(raw);
  await asService(deps.sql, async (tx) => {
    await requireRole(tx, userId, ['cleaner'], 'Solo los limpiadores registran una cuenta para pagos');
    const [p] = await tx.query<{ rut: string | null }>('select rut from public.profile_private where user_id = $1', [userId]);
    if (!p?.rut) throw new DomainError('Primero guarda tu RUT en los datos del perfil: la cuenta debe estar a tu nombre', 'invalid_input');
    const [old] = await tx.query<{ bank: string; account_type: string; account_number: string }>('select * from public.payout_accounts where user_id = $1 for update', [userId]);
    if (old && old.bank === a.bank && old.account_type === a.accountType && old.account_number === a.accountNumber) return;
    await tx.query(
      `insert into public.payout_accounts (user_id, bank, account_type, account_number) values ($1,$2,$3,$4)
       on conflict (user_id) do update set bank = excluded.bank, account_type = excluded.account_type, account_number = excluded.account_number, changed_at = $5`,
      [userId, a.bank, a.accountType, a.accountNumber, nowOf(deps).toISOString()],
    );
    if (old) {
      await tx.query('insert into public.notifications (user_id, text) values ($1, $2)', [userId, 'Cambiaste la cuenta donde recibes tus pagos. Si no fuiste tú, escribe a Soporte de inmediato.']);
      await audit(tx, userId, 'Cambió su cuenta para pagos', `${a.bank} ${maskAccount(a.accountNumber)}`);
    }
  });
}

export async function payoutAccount(sql: Sql, userId: string) {
  try {
    const [a] = await asService(sql, (tx) => tx.query<{ bank: string; account_type: 'corriente' | 'vista'; account_number: string }>('select bank, account_type, account_number from public.payout_accounts where user_id = $1', [userId]));
    // the full number never goes back to the browser
    return { available: true, account: a ? { bank: a.bank, type: a.account_type, masked: maskAccount(a.account_number) } : null };
  } catch (e) {
    if (isMissingTable(e)) return { available: false, account: null };
    throw e;
  }
}

export interface PayoutLine {
  recipientId: string;
  name: string;
  rut: string | null;
  account: { bank: string; type: 'corriente' | 'vista'; number: string } | null;
  total: number;
  opIds: string[];
  codes: string[];
  /** can't be paid until it is fixed */
  blocked: 'account' | 'rut' | 'suspended' | null;
  /** payable, but worth a look first */
  accountChanged: boolean;
}

const LINES = `
  select o.recipient_id, p.full_name, p.suspended, pp.rut, a.bank, a.account_type, a.account_number, a.changed_at,
         sum(o.amount)::int total, array_agg(o.id::text order by o.created_at) op_ids, array_agg(b.code order by o.created_at) codes
    from ops o join public.profiles p on p.id = o.recipient_id join public.bookings b on b.id = o.booking_id
    left join public.profile_private pp on pp.user_id = o.recipient_id
    left join public.payout_accounts a on a.user_id = o.recipient_id
   group by 1,2,3,4,5,6,7,8 order by p.full_name`;

function toLine(r: Record<string, any>, now: Date): PayoutLine {
  return {
    recipientId: r.recipient_id, name: r.full_name, rut: r.rut, total: r.total, opIds: r.op_ids, codes: r.codes,
    account: r.account_number ? { bank: r.bank, type: r.account_type, number: r.account_number } : null,
    blocked: r.suspended ? 'suspended' : !r.rut ? 'rut' : !r.account_number ? 'account' : null,
    accountChanged: !!r.changed_at && now.getTime() - new Date(r.changed_at).getTime() < ACCOUNT_CHANGE_WATCH_HOURS * 3_600_000,
  };
}

/** Everything owed today, one line per person. */
export function payoutLines(deps: Deps): Promise<PayoutLine[]> {
  return asService(deps.sql, async (tx) =>
    (await tx.query(`with ops as (select * from public.payment_ops where op = 'payout' and status = 'pending') ${LINES}`)).map((r) => toLine(r, nowOf(deps))),
  );
}

/** One admin approval pays everyone selected. */
export async function approvePayouts(deps: Deps, adminId: string, opIds: string[], provider = getPayoutProvider(deps.payments.name)) {
  if (!opIds.length) throw new DomainError('Elige al menos un pago', 'invalid_input');
  if (!provider) throw new DomainError('Todavía no hay un servicio de transferencias conectado. Usa el archivo para el banco.', 'invalid_state');
  const batch = await asService(deps.sql, async (tx) => {
    await requireRole(tx, adminId, ['admin'], 'Solo administradores pueden aprobar pagos');
    const rows = await tx.query(
      `with ops as (update public.payment_ops set status = 'sending', updated_at = now()
                     where id = any($1::uuid[]) and op = 'payout' and status = 'pending' returning *) ${LINES}`, [opIds]);
    const lines = rows.map((r) => toLine(r, nowOf(deps)));
    if (!lines.length) throw new DomainError('Esos pagos ya se enviaron', 'invalid_state');
    const bad = lines.find((l) => l.blocked);
    if (bad) throw new DomainError(`No se puede pagar a ${bad.name}: revisa su RUT, su cuenta o si está suspendido`, 'invalid_input');
    const [b] = await tx.query<{ id: string }>('insert into public.payout_batches (provider, approved_by) values ($1, $2) returning id', [provider.name, adminId]);
    for (const l of lines)
      await tx.query('insert into public.payout_transfers (batch_id, recipient_id, amount, op_ids, account) values ($1,$2,$3,$4::uuid[],$5)', [
        b.id, l.recipientId, l.total, l.opIds, JSON.stringify({ ...l.account, holderName: l.name, holderRut: l.rut })]);
    const total = lines.reduce((s, l) => s + l.total, 0);
    await audit(tx, adminId, 'Pagos aprobados', `${lines.length} transferencias · ${formatCLP(total)} · ${provider.name}`);
    return { id: b.id, total, people: lines.length };
  });
  const sent = await sendTransfers(deps, provider);
  return { ...batch, ...sent };
}

const MAX_ATTEMPTS = 8;

/** Sends approved transfers. Safe to repeat: the transfer id is the provider's idempotency key. */
export async function sendTransfers(deps: Deps, provider: PayoutProvider | null = getPayoutProvider(deps.payments.name)) {
  const out = { paid: 0, failed: 0 };
  if (!provider) return out;
  const due = await asService(deps.sql, (tx) =>
    tx.query<{ id: string; amount: number; account: any; attempts: number; recipient_id: string; op_ids: string[] }>(
      `update public.payout_transfers t set attempts = attempts + 1, updated_at = now()
        where t.id in (select x.id from public.payout_transfers x join public.payout_batches b on b.id = x.batch_id
                        where x.status = 'pending' and b.provider = $1 and (x.attempts = 0 or x.updated_at < now() - interval '2 minutes')
                        order by x.created_at limit 50 for update of x skip locked)
        returning t.id, t.amount, t.account, t.attempts, t.recipient_id, t.op_ids::text[] op_ids`, [provider.name]),
  );
  for (const t of due) {
    let status: 'succeeded' | 'failed' | 'pending' | 'review' = 'pending';
    let ref: string | null = null;
    let error: string | null = null;
    try {
      const r = await provider.send({ idempotencyKey: t.id, amount: t.amount, ...t.account, comment: 'Naki, pago de limpiezas' });
      status = r.state;
      ref = r.ref;
      error = r.error ?? null;
    } catch (e) {
      // no clear answer: the money may have left, so never offer it for payment again without a check
      error = (e as Error).message;
    }
    if (status === 'pending' && t.attempts >= MAX_ATTEMPTS) status = 'review';
    await settle(deps, t, status, ref, error);
    if (status === 'succeeded') out.paid++;
    if (status === 'failed') out.failed++;
  }
  return out;
}

async function settle(deps: Deps, t: { id: string; amount: number; account: any; recipient_id: string; op_ids: string[] }, status: string, ref: string | null, error: string | null) {
  await asService(deps.sql, async (tx) => {
    const final = status === 'succeeded' || status === 'failed';
    const account = final ? { ...t.account, number: maskAccount(t.account.number) } : t.account;
    const [row] = await tx.query(
      `update public.payout_transfers set status = $2, provider_ref = coalesce($3, provider_ref), last_error = $4, account = $5, updated_at = now()
        where id = $1 and status in ('pending', 'review') returning id`,
      [t.id, status, ref, error?.slice(0, 300) ?? null, JSON.stringify(account)]);
    if (!row) return;
    if (final)
      await tx.query(`update public.payment_ops set status = $2, provider_ref = $3, updated_at = now() where id = any($1::uuid[]) and status = 'sending'`, [
        t.op_ids, status === 'succeeded' ? 'succeeded' : 'pending', status === 'succeeded' ? ref : null]);
    if (status === 'succeeded')
      await tx.query('insert into public.notifications (user_id, text) values ($1, $2)', [t.recipient_id, `Te transferimos ${formatCLP(t.amount)} (ref. ${ref}).`]);
    if (status === 'failed' || status === 'review') {
      const [{ full_name: name }] = await tx.query<{ full_name: string }>('select full_name from public.profiles where id = $1', [t.recipient_id]);
      for (const s of await staffIds(tx))
        await tx.query('insert into public.notifications (user_id, text) values ($1, $2)', [s, status === 'failed'
          ? `No salió la transferencia de ${formatCLP(t.amount)} a ${name}. Volvió a la lista de pagos.`
          : `URGENTE: no sabemos si llegó la transferencia de ${formatCLP(t.amount)} a ${name}. Revisa el banco antes de pagar de nuevo.`]);
    }
  });
}

/** After checking the bank, an admin says whether a transfer with no clear answer arrived. */
export async function resolveTransfer(deps: Deps, adminId: string, transferId: string, arrived: boolean) {
  const t = await asService(deps.sql, async (tx) => {
    await requireRole(tx, adminId, ['admin'], 'Solo administradores pueden aprobar pagos');
    const [row] = await tx.query<any>(`select id, amount, account, recipient_id, op_ids::text[] op_ids, provider_ref from public.payout_transfers where id = $1 and status = 'review'`, [transferId]);
    if (!row) throw new DomainError('Esa transferencia ya está resuelta', 'invalid_state');
    await audit(tx, adminId, 'Transferencia revisada', `${transferId} ${arrived ? 'llegó' : 'no llegó'}`);
    return row;
  });
  await settle(deps, t, arrived ? 'succeeded' : 'failed', arrived ? (t.provider_ref ?? 'revisada') : null, null);
}
