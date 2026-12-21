import 'server-only';
import { randomUUID } from 'node:crypto';
import { cookies } from 'next/headers';
import { getSql } from './db/postgres';
import { asService, type Sql } from './db/sql';
import { makeI18n, type Lang } from './i18n';
import { CONSENT_COOKIE, VISITOR_COOKIE, VISITOR_MAX_AGE, parseConsent } from './consent';

export interface EventInput {
  name: string;
  path?: string;
  referrer?: string | null;
  utm?: { source?: string | null; medium?: string | null; campaign?: string | null };
  device?: 'mobile' | 'tablet' | 'desktop' | null;
  userId?: string | null;
  visitorId?: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clip = (v: string | null | undefined, n: number) => (v ? v.slice(0, n) : null);

/** Replace ids in paths so metrics never store booking or property ids. */
export function normalizePath(path: string): string {
  const p = (path.split(/[?#]/)[0] || '/').slice(0, 300);
  return p.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '[id]').replace(/\/\d{3,}(?=\/|$)/g, '/[n]');
}

/** Keep only the referring site's host, never the full URL; ignore our own domain. */
export function referrerHost(ref: string | null | undefined, ownHost?: string | null): string | null {
  if (!ref) return null;
  try {
    const h = new URL(ref).hostname.replace(/^www\./, '');
    if (ownHost && h === ownHost.replace(/^www\./, '').split(':')[0]) return null;
    return h.slice(0, 200);
  } catch {
    return null;
  }
}

export function deviceOf(ua: string | null | undefined): 'mobile' | 'tablet' | 'desktop' | null {
  if (!ua) return null;
  if (/ipad|tablet/i.test(ua)) return 'tablet';
  if (/mobi|android|iphone/i.test(ua)) return 'mobile';
  return 'desktop';
}

export const isBot = (ua: string | null | undefined) => !ua || /bot|crawl|spider|slurp|preview|headless|lighthouse/i.test(ua);

export async function insertEvent(sql: Sql, e: EventInput) {
  await asService(sql, (tx) =>
    tx.query(
      `insert into public.analytics_events (visitor_id, user_id, name, path, referrer, utm_source, utm_medium, utm_campaign, device)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        e.visitorId && UUID.test(e.visitorId) ? e.visitorId : null,
        e.userId ?? null,
        e.name,
        normalizePath(e.path ?? ''),
        clip(e.referrer, 200),
        clip(e.utm?.source, 80),
        clip(e.utm?.medium, 80),
        clip(e.utm?.campaign, 80),
        e.device ?? null,
      ],
    ),
  );
}

/**
 * Record a server-side funnel event (signup, booking created, payment secured),
 * only for visitors who accepted metric cookies. Never throws: metrics must not
 * break the product.
 */
export async function track(name: string, opts: { path?: string; userId?: string | null } = {}) {
  try {
    const jar = await cookies();
    if (!parseConsent(jar.get(CONSENT_COOKIE)?.value)?.analytics) return;
    let visitorId = jar.get(VISITOR_COOKIE)?.value ?? null;
    if (!visitorId || !UUID.test(visitorId)) {
      visitorId = randomUUID();
      jar.set(VISITOR_COOKIE, visitorId, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: VISITOR_MAX_AGE });
    }
    await insertEvent(getSql(), { name, path: opts.path, userId: opts.userId, visitorId });
  } catch (e) {
    console.error('metrics', e);
  }
}

export interface MetricsOverview {
  days: number;
  visitors: number;
  pageViews: number;
  consent: { given: number; denied: number };
  topPages: { path: string; views: number }[];
  sources: { source: string; visitors: number }[];
  devices: { device: string; visitors: number }[];
  daily: { day: string; visitors: number; views: number }[];
  funnel: { label: string; value: number; hint: string }[];
  waitlist: { total: number; bySegment: { segment: string; n: number }[]; byComuna: { comuna: string; n: number }[]; recent: { email: string; name: string; segment: string; comuna: string; created_at: string }[] };
}

/** Admin dashboard. Visitor numbers count only people who accepted metric cookies. */
export async function metricsOverview(days = 30, lang: Lang = 'es'): Promise<MetricsOverview> {
  const { t } = makeI18n(lang);
  return asService(getSql(), async (tx) => {
    const since = `now() - make_interval(days => ${Math.max(1, Math.min(365, Math.floor(days)))})`;
    const [tot] = await tx.query<{ visitors: number; views: number; given: number; denied: number; cta: number }>(
      `select count(distinct visitor_id) filter (where name = 'page_view')::int visitors,
              count(*) filter (where name = 'page_view')::int views,
              count(*) filter (where name = 'consent_given')::int given,
              count(*) filter (where name = 'consent_denied')::int denied,
              count(distinct visitor_id) filter (where name = 'cta_click')::int cta
         from public.analytics_events where created_at > ${since}`);
    const topPages = await tx.query<{ path: string; views: number }>(
      `select path, count(*)::int views from public.analytics_events where name = 'page_view' and created_at > ${since}
        group by path order by views desc limit 10`);
    const sources = await tx.query<{ source: string; visitors: number }>(
      `select coalesce(utm_source, referrer, 'Directo') source, count(distinct visitor_id)::int visitors
         from (select distinct on (visitor_id) visitor_id, utm_source, referrer from public.analytics_events
                where name = 'page_view' and created_at > ${since} and visitor_id is not null order by visitor_id, id) first_touch
        group by 1 order by visitors desc limit 10`);
    const devices = await tx.query<{ device: string; visitors: number }>(
      `select coalesce(device, '—') device, count(distinct visitor_id)::int visitors from public.analytics_events
        where name = 'page_view' and created_at > ${since} group by 1 order by visitors desc`);
    const daily = await tx.query<{ day: string; visitors: number; views: number }>(
      `select to_char(date_trunc('day', created_at at time zone 'America/Santiago'), 'YYYY-MM-DD') as day,
              count(distinct visitor_id)::int visitors, count(*)::int views
         from public.analytics_events where name = 'page_view' and created_at > ${since} group by 1 order by 1`);
    const [f] = await tx.query<{ signups: number; clients: number; cleaners: number; booked: number; paid: number; waitlist: number }>(
      `select (select count(*)::int from public.profiles where created_at > ${since} and role in ('client','cleaner')) signups,
              (select count(*)::int from public.profiles where created_at > ${since} and role = 'client') clients,
              (select count(*)::int from public.profiles where created_at > ${since} and role = 'cleaner') cleaners,
              (select count(distinct client_id)::int from public.bookings where created_at > ${since}) booked,
              (select count(distinct client_id)::int from public.bookings where created_at > ${since} and payment_state <> 'pending') paid,
              (select count(*)::int from public.waitlist where created_at > ${since}) waitlist`);
    const [wt] = await tx.query<{ n: number }>('select count(*)::int n from public.waitlist');
    const bySegment = await tx.query<{ segment: string; n: number }>('select segment, count(*)::int n from public.waitlist group by 1 order by 2 desc');
    const byComuna = await tx.query<{ comuna: string; n: number }>(`select coalesce(nullif(comuna, ''), 'Sin comuna') comuna, count(*)::int n from public.waitlist group by 1 order by 2 desc limit 10`);
    const recent = await tx.query<{ email: string; name: string; segment: string; comuna: string; created_at: string }>(
      'select email, name, segment, comuna, created_at from public.waitlist order by created_at desc limit 10');
    return {
      days,
      visitors: tot.visitors,
      pageViews: tot.views,
      consent: { given: tot.given, denied: tot.denied },
      topPages,
      sources,
      devices,
      daily,
      funnel: [
        { label: t('Visitantes (con métricas aceptadas)', 'Visitors (analytics accepted)'), value: tot.visitors, hint: t('Personas distintas que aceptaron cookies de métricas', 'Unique people who accepted analytics cookies') },
        { label: t('Hicieron clic en un botón principal', 'Clicked a main button'), value: tot.cta, hint: t('"Reservar", "Quiero trabajar", "Crear cuenta"', '"Book", "I want to work", "Create account"') },
        { label: t('Se unieron a la lista de espera', 'Joined the waitlist'), value: f.waitlist, hint: t('Todas, aceptaran o no cookies', 'All of them, with or without cookies') },
        { label: t('Cuentas nuevas', 'New accounts'), value: f.signups, hint: t(`${f.clients} clientes · ${f.cleaners} limpiadores`, `${f.clients} clients · ${f.cleaners} cleaners`) },
        { label: t('Clientes que crearon una reserva', 'Clients who created a booking'), value: f.booked, hint: t('Distintos, en el periodo', 'Unique, in the period') },
        { label: t('Clientes que pagaron', 'Clients who paid'), value: f.paid, hint: t('Pago retenido o transferencia confirmada', 'Payment held or transfer confirmed') },
      ],
      waitlist: { total: wt.n, bySegment, byComuna, recent },
    };
  });
}
