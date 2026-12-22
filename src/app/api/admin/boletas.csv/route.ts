import { NextResponse, type NextRequest } from 'next/server';
import { getMe } from '@/lib/auth';
import { getSql } from '@/lib/db/postgres';
import { asService, isMissingTable } from '@/lib/db/sql';
import { isPeriod, monthDocuments, periodOf } from '@/lib/services/tax';
import { chileParts } from '@/lib/services/time';

const cell = (v: unknown) => {
  const s = String(v ?? '');
  // neutralize spreadsheet formulas and quote everything
  return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
};

/** A month of Naki's receipts, for the accountant. ?mes=YYYY-MM (default: this month) */
export async function GET(req: NextRequest) {
  const me = await getMe();
  if (!me || me.role !== 'admin') return new NextResponse('No autorizado', { status: 403 });
  const asked = req.nextUrl.searchParams.get('mes');
  const period = isPeriod(asked) ? asked : periodOf(new Date());
  try {
    const docs = await asService(getSql(), (tx) => monthDocuments(tx, period));
    const csv = [
      ['Folio', 'Fecha', 'Reserva', 'Concepto', 'Receptor', 'Neto', 'IVA', 'Total', 'Validez'],
      ...docs.map((d) => [d.folio, chileParts(new Date(d.created_at)).date, d.code, d.concept === 'client_fee' ? 'Tarifa de servicio' : 'Comisión', d.recipient, d.net, d.iva, d.total, d.provider === 'simulado' ? 'SIMULADO: sin validez tributaria' : 'Emitido']),
    ].map((r) => r.map(cell).join(';')).join('\r\n');
    return new NextResponse('\ufeff' + csv, {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="naki-boletas-${period}.csv"` },
    });
  } catch (e) {
    if (isMissingTable(e)) return new NextResponse('Muy pronto', { status: 404 });
    throw e;
  }
}
