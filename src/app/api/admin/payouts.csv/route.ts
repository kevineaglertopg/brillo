import { NextResponse } from 'next/server';
import { getMe } from '@/lib/auth';
import { adminOverview } from '@/lib/queries';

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
  const csv = [['Nombre', 'RUT', 'Monto CLP', 'Reservas'], ...[...rows.values()].map((r) => [r.name, r.rut ?? '', r.total, r.codes.join(' ')])]
    .map((r) => r.map(cell).join(';'))
    .join('\r\n');
  return new NextResponse('﻿' + csv, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="brillo-pagos-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
