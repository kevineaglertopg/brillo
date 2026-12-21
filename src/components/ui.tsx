import Link from 'next/link';
import { formatCLP } from '@/core/pricing';
import type { BookingStatus } from '@/core/types';
import { getI18n } from '@/lib/i18n/server';

/** [Spanish, English, badge classes] */
export const STATUS: Record<BookingStatus, [string, string, string]> = {
  requested: ['Solicitud directa', 'Direct request', 'bg-amber-100 text-amber-800'],
  open: ['Buscando limpiador', 'Finding a cleaner', 'bg-sky-100 text-sky-800'],
  accepted: ['Confirmada', 'Confirmed', 'bg-brand-100 text-brand-700'],
  in_progress: ['En curso', 'In progress', 'bg-brand-600 text-white'],
  submitted: ['Por aprobar', 'To approve', 'bg-lemon text-ink'],
  disputed: ['En revisión', 'Under review', 'bg-red-100 text-red-800'],
  completed: ['Completada', 'Completed', 'bg-slate-100 text-brand-600'],
  cancelled: ['Cancelada', 'Cancelled', 'bg-slate-200 text-slate-700'],
  refunded: ['Reembolsada', 'Refunded', 'bg-slate-200 text-slate-700'],
};

/** [Spanish, English] */
export const PAYMENT: Record<string, [string, string]> = {
  pending: ['Pago pendiente', 'Payment pending'],
  authorized: ['Retenido en garantía', 'Held in escrow'],
  captured: ['Cobrado', 'Charged'],
  partially_refunded: ['Cobro parcial / reembolso parcial', 'Partly charged / partly refunded'],
  refunded: ['Reembolsado', 'Refunded'],
  voided: ['Retención liberada', 'Hold released'],
};

export function Badge({ children, className = 'bg-slate-100 text-slate-700' }: { children: React.ReactNode; className?: string }) {
  return <span className={`inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${className}`}>{children}</span>;
}

export async function StatusBadge({ status, paymentPending }: { status: BookingStatus; paymentPending?: boolean }) {
  const { t } = await getI18n();
  if (paymentPending && (status === 'open' || status === 'requested')) return <Badge className="bg-orange-100 text-orange-800">{t('Falta pagar', 'Payment due')}</Badge>;
  const [es, en, cls] = STATUS[status];
  return <Badge className={cls}>{t(es, en)}</Badge>;
}

export function Money({ value, className }: { value: number; className?: string }) {
  return <span className={className}>{formatCLP(value)}</span>;
}

export async function Flash({ ok, error }: { ok?: string; error?: string }) {
  const { tr } = await getI18n();
  if (error)
    return (
      <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
        {tr(error)}
      </div>
    );
  if (ok)
    return (
      <div role="status" className="mb-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-700">
        {tr(ok)}
      </div>
    );
  return null;
}

export function Empty({ title, children, href, cta }: { title: string; children?: React.ReactNode; href?: string; cta?: string }) {
  return (
    <div className="card py-10 text-center">
      <p className="h2">{title}</p>
      {children && <p className="muted mt-1 text-sm">{children}</p>}
      {href && cta && (
        <Link href={href} className="btn-primary mt-4">
          {cta}
        </Link>
      )}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="border-t-2 border-ink pt-2.5">
      <div className="text-sm font-medium text-slate-600">{label}</div>
      <div className="mt-0.5 font-display text-3xl font-bold tracking-tight tabular-nums">{value}</div>
      {hint && <div className="muted mt-0.5 text-xs">{hint}</div>}
    </div>
  );
}

export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-2xl font-extrabold tracking-tight ${dark ? 'text-white' : 'text-ink'}`}>
      {/* The "n" is an open door. Logo proposal, keep in sync with src/app/icon.svg */}
      <svg aria-hidden viewBox="0 0 38 40" className="h-[0.95em] w-auto">
        <path d="M0 40V19a19 19 0 0 1 38 0v21H26V20a7 7 0 0 0-14 0v20z" className={dark ? 'fill-lemon' : 'fill-brand-600'} />
      </svg>
      Naki
    </span>
  );
}

export async function Stars({ value }: { value: number }) {
  const { t } = await getI18n();
  return (
    <span aria-label={`${value.toFixed(1)} ${t('de', 'out of')} 5`} className="text-lemon-600">
      {'★'.repeat(Math.round(value))}
      <span className="text-slate-300">{'★'.repeat(5 - Math.round(value))}</span>
    </span>
  );
}

type SP = Promise<Record<string, string | string[] | undefined>>;
export async function flashFrom(searchParams: SP) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return { ok: one(sp.ok), error: one(sp.error) };
}

const USAGE_BADGE: Record<string, [string, string, string]> = {
  short_rental: ['Airbnb', 'Airbnb', 'bg-sky-100 text-sky-800'],
  home: ['Hogar', 'Home', 'bg-brand-100 text-brand-700'],
  office: ['Oficina', 'Office', 'bg-slate-200 text-slate-700'],
};
export async function UsageBadge({ usage }: { usage: string }) {
  const { t } = await getI18n();
  const [es, en, cls] = USAGE_BADGE[usage] ?? USAGE_BADGE.short_rental;
  return <Badge className={`ml-1 ${cls}`}>{t(es, en)}</Badge>;
}

/** Share of accepted jobs the cleaner completed (late cancellations and no-shows count against it). */
export async function Reliability({ pct }: { pct: number | null | undefined }) {
  const { t } = await getI18n();
  if (pct == null) return <span className="text-xs text-slate-500">{t('Nuevo', 'New')}</span>;
  const cls = pct >= 95 ? 'text-green-700' : pct >= 85 ? 'text-amber-700' : 'text-red-700';
  return <span className={`text-xs font-semibold ${cls}`}>{pct}% {t('cumplimiento', 'reliability')}</span>;
}
