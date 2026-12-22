import { NextResponse } from 'next/server';
import { getMe } from '@/lib/auth';
import { adminOverview } from '@/lib/queries';
import { asService, isMissingTable } from '@/lib/db/sql';
import { getSql } from '@/lib/db/postgres';
import { ACCOUNT_TYPES } from '@/core';
import { audit } from '@/lib/services/bookings';

const cell = (v: unknown) => {
  const s = String(v ?? '');
  // neutralize spreadsheet formulas and quote everything
  return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
};

/** Pending cleaner payouts grouped by person, for the bank's bulk-transfer upload. */
export async function GET() {
  const me = await getMe();
  if (!me || me.role !== 'admin') return new NextResponse('No autorizado', { status: 403 });
  const { payouts } = await adminOverview();
  const rows = new Map<string, { name: string; rut: string | null; total: number; codes: string[] }>();
  for (const p of payouts) {
    const r = rows.get(p.recipient_id) ?? { name: p.full_name, rut: p.rut, total: 0, codes: [] };
    r.total += p.amount;
    r.codes.push(p.booking_code);
    rows.set(p.recipient_id, r);
  }
  const accounts = await asService(getSql(), async (tx) => {
    const found = await tx.query<{ user_id: string; bank: string; account_type: keyof typeof ACCOUNT_TYPES; account_number: string }>('select * from public.payout_accounts where user_id = any($1::uuid[])', [[...rows.keys()]]);
    await audit(tx, me.id, 'Descargó el archivo de pagos', `${rows.size} personas`);
    return new Map(found.map((a) => [a.user_id, a]));
  }).catch((e) => {
    if (isMissingTable(e)) return new Map<string, never>();
    throw e;
  });
  const bank = (id: string) => {
    const a = accounts.get(id);
    // leading zeros matter and spreadsheets drop them: the apostrophe keeps the number as text
    return a ? [a.bank, ACCOUNT_TYPES[a.account_type][0], `'${a.account_number}`] : ['', '', ''];
  };
  const csv = [['Nombre', 'RUT', 'Banco', 'Tipo de cuenta', 'N° de cuenta', 'Monto CLP', 'Reservas'], ...[...rows].map(([id, r]) => [r.name, r.rut ?? '', ...bank(id), r.total, r.codes.join(' ')])]
    .map((r) => r.map(cell).join(';'))
    .join('\r\n');
  return new NextResponse('﻿' + csv, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="naki-pagos-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
