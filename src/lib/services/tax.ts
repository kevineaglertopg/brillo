/** Naki's receipts for its own income, and the month's totals for the accountant. */
import { z } from 'zod';
import { DomainError, formatCLP, nakiIncome, splitIva, type PriceSnapshot } from '@/core';
import { asService, type Sql } from '@/lib/db/sql';
import { getTaxProvider } from '@/lib/tax';
import { audit, type Deps } from './bookings';
import { requireRole } from './roles';
import { chileParts } from './time';

const nowOf = (d: Deps) => (d.now ? d.now() : new Date());
export const periodOf = (d: Date) => chileParts(d).date.slice(0, 7);
export const isPeriod = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export function previousPeriod(p: string) {
  const [y, m] = p.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** One document for the host's fee and one for the cleaner's commission, for each settled booking. */
export async function issueReceipts(deps: Deps, provider = getTaxProvider(deps.payments.name)) {
  if (!provider) return 0;
  const period = periodOf(nowOf(deps));
  return asService(deps.sql, async (tx) => {
    const rows = await tx.query<{ id: string; client_id: string; payee: string | null; price: PriceSnapshot; refund: number }>(
      `select b.id, b.client_id, b.price, l.refund,
              coalesce(b.cleaner_id, (select o.recipient_id from public.payment_ops o where o.booking_id = b.id and o.op = 'payout' limit 1)) payee
         from public.bookings b
         join (select booking_id, sum(amount) filter (where type = 'client_charge')::int charge, coalesce(sum(amount) filter (where type = 'client_refund'), 0)::int refund
                 from public.ledger_entries group by booking_id) l on l.booking_id = b.id
        where b.status in ('completed', 'cancelled', 'refunded') and l.charge > l.refund
          and not exists (select 1 from public.tax_documents d where d.booking_id = b.id)
        order by b.updated_at limit 100 for update of b skip locked`);
    let issued = 0;
    for (const b of rows) {
      const income = nakiIncome(b.price, b.refund);
      for (const [concept, recipient, total] of [['client_fee', b.client_id, income.clientFee], ['cleaner_commission', b.payee, income.cleanerCommission]] as const) {
        if (!recipient || total <= 0) continue;
        const v = splitIva(total);
        const { folio } = await provider.issue(tx, { idempotencyKey: `${b.id}:${concept}`, ...v });
        await tx.query('insert into public.tax_documents (booking_id, concept, recipient_id, net, iva, total, period, provider, folio) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
          [b.id, concept, recipient, v.net, v.iva, v.total, period, provider.name, folio]);
        issued++;
      }
    }
    return issued;
  });
}

export interface MonthTotals { documents: number; net: number; iva: number; total: number; clientFees: number; commissions: number; bookings: number }

export async function monthTotals(tx: Sql, period: string): Promise<MonthTotals> {
  const [r] = await tx.query<any>(
    `select count(*)::int documents, count(distinct booking_id)::int bookings, coalesce(sum(net),0)::int net, coalesce(sum(iva),0)::int iva, coalesce(sum(total),0)::int total,
            coalesce(sum(total) filter (where concept = 'client_fee'),0)::int "clientFees", coalesce(sum(total) filter (where concept = 'cleaner_commission'),0)::int commissions
       from public.tax_documents where period = $1`, [period]);
  return r;
}

export function monthDocuments(tx: Sql, period: string, limit = 5000) {
  return tx.query<{ folio: string; created_at: string; concept: string; code: string; recipient: string; net: number; iva: number; total: number; provider: string }>(
    `select d.folio, d.created_at, d.concept, b.code, p.full_name recipient, d.net, d.iva, d.total, d.provider
       from public.tax_documents d join public.bookings b on b.id = d.booking_id join public.profiles p on p.id = d.recipient_id
      where d.period = $1 order by d.created_at, d.id limit $2`, [period, limit]);
}

async function queueReport(tx: Sql, period: string, to: string, closed: boolean) {
  const s = await monthTotals(tx, period);
  const [{ sim }] = await tx.query<{ sim: boolean }>(`select exists (select 1 from public.tax_documents where period = $1 and provider = 'simulado') sim`, [period]);
  const body = [
    sim ? 'SIMULACIÓN: estos documentos no existen en el SII y no tienen validez tributaria.\n' : '',
    `Resumen de Naki, ${period}${closed ? '' : ' (mes en curso)'}`,
    `Limpiezas cerradas: ${s.bookings}`,
    `Documentos emitidos: ${s.documents}`,
    `Tarifas a clientes: ${formatCLP(s.clientFees)}`,
    `Comisiones a limpiadores: ${formatCLP(s.commissions)}`,
    `Neto: ${formatCLP(s.net)}`,
    `IVA débito: ${formatCLP(s.iva)}`,
    `Total: ${formatCLP(s.total)}`,
    '\nNo incluye las comisiones del medio de pago ni otros gastos. El detalle por documento lo descarga Naki en su panel.',
  ].filter(Boolean).join('\n');
  await tx.query(`insert into public.outbound_messages (channel, recipient, subject, body) values ('email', $1, $2, $3)`, [to, `Naki: resumen ${period}`, body]);
  return s;
}

/** On the first run of each month, close the previous one and email it to the accountant. */
export async function closeMonth(deps: Deps) {
  const period = previousPeriod(periodOf(nowOf(deps)));
  return asService(deps.sql, async (tx) => {
    const [c] = await tx.query<{ accountant_email: string | null }>('select accountant_email from public.automation_config where id = 1');
    if (!c?.accountant_email) return false;
    const totals = await monthTotals(tx, period);
    if (!totals.documents) return false;
    const [row] = await tx.query('insert into public.monthly_reports (period, totals) values ($1, $2) on conflict do nothing returning period', [period, JSON.stringify(totals)]);
    if (!row) return false;
    await queueReport(tx, period, c.accountant_email, true);
    return true;
  });
}

export async function saveAccountant(deps: Deps, adminId: string, email: string) {
  const to = email.trim() ? z.email().max(200).parse(email.trim().toLowerCase()) : null;
  await asService(deps.sql, async (tx) => {
    await requireRole(tx, adminId, ['admin']);
    await tx.query('update public.automation_config set accountant_email = $1 where id = 1', [to]);
    await audit(tx, adminId, 'Correo del contador actualizado');
  });
}

/** Send the month so far, without closing it. */
export async function sendReportNow(deps: Deps, adminId: string) {
  await asService(deps.sql, async (tx) => {
    await requireRole(tx, adminId, ['admin']);
    const [c] = await tx.query<{ accountant_email: string | null }>('select accountant_email from public.automation_config where id = 1');
    if (!c?.accountant_email) throw new DomainError('Guarda primero el correo del contador', 'invalid_input');
    await queueReport(tx, periodOf(nowOf(deps)), c.accountant_email, false);
  });
}
