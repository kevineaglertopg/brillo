import Link from 'next/link';
import { Icon } from '@/components/icon';
import { Stat } from '@/components/ui';
import { requireMe } from '@/lib/auth';
import { metricsOverview } from '@/lib/analytics';
import { SEGMENTS, SEGMENTS_EN } from '@/lib/services/waitlist';
import { formatChile } from '@/lib/services/time';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Métricas', 'Analytics') };
}

const RANGES = [7, 30, 90] as const;

export default async function Metrics({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireMe('admin');
  const sp = await searchParams;
  const days = RANGES.includes(Number(sp.dias) as never) ? Number(sp.dias) : 30;
  const { t, lang, locale } = await getI18n();
  const segLabel = (s: string) => (lang === 'en' ? SEGMENTS_EN : SEGMENTS)[s as keyof typeof SEGMENTS] ?? s;
  const m = await metricsOverview(days, lang);
  const consentRate = m.consent.given + m.consent.denied ? Math.round((100 * m.consent.given) / (m.consent.given + m.consent.denied)) : null;
  const maxDaily = Math.max(1, ...m.daily.map((d) => d.visitors));
  const top = m.funnel[0].value || 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <Link href="/app/admin" className="inline-flex min-h-9 items-center gap-1 text-sm text-slate-600 hover:underline"><Icon name="back" className="size-4" />{t('Administración', 'Admin')}</Link>
          <h1 className="h1">{t('Métricas', 'Analytics')}</h1>
        </div>
        <nav className="flex gap-1" aria-label={t('Periodo', 'Period')}>
          {RANGES.map((r) => (
            <Link key={r} href={`?dias=${r}`} className={`btn btn-sm ${r === days ? 'border-brand-600 bg-brand-50 text-brand-700' : ''}`}>{t(`${r} días`, `${r} days`)}</Link>
          ))}
        </nav>
      </div>
      <p className="muted text-xs">{t('Las visitas cuentan solo a quienes aceptaron cookies de métricas', 'Visits only count people who accepted analytics cookies')}{consentRate != null && t(` (${consentRate}% de quienes respondieron el aviso)`, ` (${consentRate}% of those who answered the banner)`)}. {t('Las cuentas, reservas y la lista de espera cuentan a todos.', 'Accounts, bookings and the waitlist count everyone.')}</p>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <Stat label={t('Visitantes', 'Visitors')} value={m.visitors} hint={t(`Últimos ${days} días`, `Last ${days} days`)} />
        <Stat label={t('Páginas vistas', 'Page views')} value={m.pageViews} hint={m.visitors ? t(`${(m.pageViews / m.visitors).toFixed(1)} por visitante`, `${(m.pageViews / m.visitors).toFixed(1)} per visitor`) : undefined} />
        <Stat label={t('Lista de espera', 'Waitlist')} value={m.waitlist.total} hint={t('Total histórico', 'All-time total')} />
        <Stat label={t('Aceptan métricas', 'Accept analytics')} value={consentRate == null ? '—' : `${consentRate}%`} hint={t(`${m.consent.given} sí · ${m.consent.denied} no`, `${m.consent.given} yes · ${m.consent.denied} no`)} />
      </div>

      <section className="card">
        <h2 className="h2">{t('Embudo', 'Funnel')}</h2>
        <ol className="mt-3 space-y-2">
          {m.funnel.map((f) => (
            <li key={f.label} className="text-sm">
              <div className="flex justify-between gap-2"><span>{f.label}</span><b className="tabular-nums">{f.value}</b></div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="step-fill h-full rounded-full bg-brand-600" style={{ width: `${Math.min(100, (100 * f.value) / top)}%` }} /></div>
              <div className="text-[11px] text-slate-500">{f.hint}</div>
            </li>
          ))}
        </ol>
      </section>

      {m.daily.length > 0 && (
        <section className="card">
          <h2 className="h2">{t('Visitantes por día', 'Visitors per day')}</h2>
          <div className="mt-4 flex h-32 items-end gap-1" role="img" aria-label={t('Visitantes por día', 'Visitors per day')}>
            {m.daily.map((d) => (
              <div key={d.day} title={t(`${d.day}: ${d.visitors} visitantes, ${d.views} páginas`, `${d.day}: ${d.visitors} visitors, ${d.views} pages`)} className="max-w-10 flex-1 rounded-t bg-brand-500/80" style={{ height: `${(100 * d.visitors) / maxDaily}%` }} />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-slate-500"><span>{m.daily[0].day}</span><span>{m.daily.at(-1)!.day}</span></div>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <Table empty={t('Sin datos todavía.', 'No data yet.')} title={t('Páginas más vistas', 'Top pages')} rows={m.topPages.map((p) => [p.path, p.views])} />
        <Table empty={t('Sin datos todavía.', 'No data yet.')} title={t('De dónde llegan', 'Where they come from')} rows={m.sources.map((s) => [s.source, s.visitors])} hint={t('Primera visita: utm_source o sitio de origen', 'First visit: utm_source or referring site')} />
        <Table empty={t('Sin datos todavía.', 'No data yet.')} title={t('Dispositivos', 'Devices')} rows={m.devices.map((d) => [{ mobile: t('Celular', 'Mobile'), tablet: 'Tablet', desktop: t('Computador', 'Desktop') }[d.device] ?? d.device, d.visitors])} />
      </div>

      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="h2">{t('Lista de espera', 'Waitlist')}</h2>
          {m.waitlist.total > 0 && <Link href="/api/admin/waitlist.csv" className="btn btn-sm">{t('Descargar CSV', 'Download CSV')}</Link>}
        </div>
        <p className="muted mt-1 text-xs">{t('Sirve como evidencia de demanda al postular a fondos (meta del plan: 100 personas, 50 anfitriones en 2–3 comunas, 30 limpiadores).', 'Useful as evidence of demand when applying for funding (plan goal: 100 people, 50 hosts in 2–3 comunas, 30 cleaners).')}</p>
        <div className="mt-3 grid gap-5 lg:grid-cols-3">
          <Table empty={t('Sin datos todavía.', 'No data yet.')} title={t('Por tipo', 'By type')} rows={m.waitlist.bySegment.map((s) => [segLabel(s.segment), s.n])} bare />
          <Table empty={t('Sin datos todavía.', 'No data yet.')} title={t('Por comuna', 'By comuna')} rows={m.waitlist.byComuna.map((c) => [c.comuna, c.n])} bare />
          <div>
            <h3 className="text-sm font-semibold">{t('Últimas inscripciones', 'Latest sign-ups')}</h3>
            <ul className="mt-2 space-y-1 text-xs">
              {m.waitlist.recent.map((r) => <li key={r.email}><b>{r.name || r.email}</b> · {segLabel(r.segment)} · {r.comuna || '—'} · {formatChile(r.created_at, { day: 'numeric', month: 'short' }, locale)}</li>)}
              {!m.waitlist.recent.length && <li className="text-slate-500">{t('Aún nadie.', 'Nobody yet.')}</li>}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}

function Table({ title, rows, hint, bare, empty }: { title: string; rows: [string, number][]; hint?: string; bare?: boolean; empty: string }) {
  return (
    <section className={bare ? '' : 'card'}>
      <h3 className={bare ? 'text-sm font-semibold' : 'font-semibold'}>{title}</h3>
      {hint && <p className="muted text-[11px]">{hint}</p>}
      {rows.length ? (
        <ul className="mt-2 space-y-1 text-sm">
          {rows.map(([k, v]) => <li key={k} className="flex justify-between gap-2"><span className="truncate text-slate-600">{k}</span><b className="tabular-nums">{v}</b></li>)}
        </ul>
      ) : <p className="muted mt-2 text-sm">{empty}</p>}
    </section>
  );
}
