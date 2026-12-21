import { NextResponse } from 'next/server';
import { getMe } from '@/lib/auth';
import { getSql } from '@/lib/db/postgres';
import { asService } from '@/lib/db/sql';
import { SEGMENTS } from '@/lib/services/waitlist';

const cell = (v: unknown) => {
  const s = String(v ?? '');
  return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
};

/** Pre-launch waitlist, for launch emails and as demand evidence for funding applications. */
export async function GET() {
  const me = await getMe();
  if (!me || me.role !== 'admin') return new NextResponse('No autorizado', { status: 403 });
  const rows = await asService(getSql(), (tx) =>
    tx.query<{ email: string; name: string; segment: keyof typeof SEGMENTS; comuna: string; properties: number | null; source: string | null; created_at: string }>(
      'select email, name, segment, comuna, properties, source, created_at from public.waitlist order by created_at'),
  );
  const csv = [['Correo', 'Nombre', 'Tipo', 'Comuna', 'Propiedades', 'Origen', 'Fecha'],
    ...rows.map((r) => [r.email, r.name, SEGMENTS[r.segment] ?? r.segment, r.comuna, r.properties ?? '', r.source ?? '', new Date(r.created_at).toISOString().slice(0, 10)])]
    .map((r) => r.map(cell).join(';'))
    .join('\r\n');
  return new NextResponse('\uFEFF' + csv, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="naki-lista-espera-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
