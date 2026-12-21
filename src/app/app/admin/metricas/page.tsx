import Link from 'next/link';
import { Stat } from '@/components/ui';
import { requireMe } from '@/lib/auth';
import { metricsOverview } from '@/lib/analytics';
import { SEGMENTS } from '@/lib/services/waitlist';
import { formatChile } from '@/lib/services/time';

export const metadata = { title: 'Métricas' };

const RANGES = [7, 30, 90] as const;

export default async function Metrics({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireMe('admin');
  const sp = await searchParams;
  const days = RANGES.includes(Number(sp.dias) as never) ? Number(sp.dias) : 30;
  const m = await metricsOverview(days);
  const consentRate = m.consent.given + m.consent.denied ? Math.round((100 * m.consent.given) / (m.consent.given + m.consent.denied)) : null;
  const maxDaily = Math.max(1, ...m.daily.map((d) => d.visitors));
  const top = m.funnel[0].value || 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <Link href="/app/admin" className="text-sm text-slate-500 hover:underline">← Administración</Link>
          <h1 className="h1">Métricas</h1>
        </div>
        <nav className="flex gap-1" aria-label="Periodo">
          {RANGES.map((r) => (
            <Link key={r} href={`?dias=${r}`} className={`btn btn-sm ${r === days ? 'border-brand-600 bg-brand-50 text-brand-700' : ''}`}>{r} días</Link>
          ))}
        </nav>
      </div>
      <p className="muted text-xs">Las visitas cuentan solo a quienes aceptaron cookies de métricas{consentRate != null && ` (${consentRate}% de quienes respondieron el aviso)`}. Las cuentas, reservas y la lista de espera cuentan a todos.</p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Visitantes" value={m.visitors} hint={`Últimos ${days} días`} />
        <Stat label="Páginas vistas" value={m.pageViews} hint={m.visitors ? `${(m.pageViews / m.visitors).toFixed(1)} por visitante` : undefined} />
        <Stat label="Lista de espera" value={m.waitlist.total} hint="Total histórico" />
        <Stat label="Aceptan métricas" value={consentRate == null ? '—' : `${consentRate}%`} hint={`${m.consent.given} sí · ${m.consent.denied} no`} />
      </div>

      <section className="card">
        <h2 className="font-semibold">Embudo</h2>
        <ol className="mt-3 space-y-2">
          {m.funnel.map((f) => (
            <li key={f.label} className="text-sm">
              <div className="flex justify-between gap-2"><span>{f.label}</span><b className="tabular-nums">{f.value}</b></div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-gradient-to-r from-brand-500 to-indigo-500" style={{ width: `${Math.min(100, (100 * f.value) / top)}%` }} /></div>
              <div className="text-[11px] text-slate-500">{f.hint}</div>
            </li>
          ))}
        </ol>
      </section>

      {m.daily.length > 0 && (
        <section className="card">
          <h2 className="font-semibold">Visitantes por día</h2>
          <div className="mt-4 flex h-32 items-end gap-1" role="img" aria-label="Visitantes por día">
            {m.daily.map((d) => (
              <div key={d.day} title={`${d.day}: ${d.visitors} visitantes, ${d.views} páginas`} className="max-w-10 flex-1 rounded-t bg-brand-500/80" style={{ height: `${(100 * d.visitors) / maxDaily}%` }} />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-slate-500"><span>{m.daily[0].day}</span><span>{m.daily.at(-1)!.day}</span></div>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <Table title="Páginas más vistas" rows={m.topPages.map((p) => [p.path, p.views])} />
        <Table title="De dónde llegan" rows={m.sources.map((s) => [s.source, s.visitors])} hint="Primera visita: utm_source o sitio de origen" />
        <Table title="Dispositivos" rows={m.devices.map((d) => [{ mobile: 'Celular', tablet: 'Tablet', desktop: 'Computador' }[d.device] ?? d.device, d.visitors])} />
      </div>

      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Lista de espera</h2>
          {m.waitlist.total > 0 && <Link href="/api/admin/waitlist.csv" className="btn btn-sm">Descargar CSV</Link>}
        </div>
        <p className="muted mt-1 text-xs">Sirve como evidencia de demanda al postular a fondos (meta del plan: 100 personas, 50 anfitriones en 2–3 comunas, 30 limpiadores).</p>
        <div className="mt-3 grid gap-5 lg:grid-cols-3">
          <Table title="Por tipo" rows={m.waitlist.bySegment.map((s) => [SEGMENTS[s.segment as keyof typeof SEGMENTS] ?? s.segment, s.n])} bare />
          <Table title="Por comuna" rows={m.waitlist.byComuna.map((c) => [c.comuna, c.n])} bare />
          <div>
            <h3 className="text-sm font-semibold">Últimas inscripciones</h3>
            <ul className="mt-2 space-y-1 text-xs">
              {m.waitlist.recent.map((r) => <li key={r.email}><b>{r.name || r.email}</b> · {SEGMENTS[r.segment as keyof typeof SEGMENTS]} · {r.comuna || '—'} · {formatChile(r.created_at, { day: 'numeric', month: 'short' })}</li>)}
              {!m.waitlist.recent.length && <li className="text-slate-500">Aún nadie.</li>}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}

function Table({ title, rows, hint, bare }: { title: string; rows: [string, number][]; hint?: string; bare?: boolean }) {
  return (
    <section className={bare ? '' : 'card'}>
      <h3 className={bare ? 'text-sm font-semibold' : 'font-semibold'}>{title}</h3>
      {hint && <p className="muted text-[11px]">{hint}</p>}
      {rows.length ? (
        <ul className="mt-2 space-y-1 text-sm">
          {rows.map(([k, v]) => <li key={k} className="flex justify-between gap-2"><span className="truncate text-slate-600">{k}</span><b className="tabular-nums">{v}</b></li>)}
        </ul>
      ) : <p className="muted mt-2 text-sm">Sin datos todavía.</p>}
    </section>
  );
}
