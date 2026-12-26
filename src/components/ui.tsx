import Link from 'next/link';
import { formatCLP } from '@/core/pricing';
import { DoorLeaf } from './door';
import { Icon } from './icon';
import type { BookingStatus } from '@/core/types';
import { getI18n } from '@/lib/i18n/server';

/** [Spanish, English, badge classes] */
export const STATUS: Record<BookingStatus, [string, string, string]> = {
  requested: ['Solicitud directa', 'Direct request', 'bg-amber-100 text-amber-800'],
  open: ['Buscando limpiador', 'Finding a cleaner', 'bg-sky-100 text-sky-800'],
  accepted: ['Confirmada', 'Confirmed', 'bg-brand-100 text-brand-700'],
  in_progress: ['En curso', 'In progress', 'bg-brand-600 text-white'],
  submitted: ['Por aprobar', 'To approve', 'bg-hold text-ink'],
  disputed: ['En revisión', 'Under review', 'bg-red-100 text-red-800'],
  completed: ['Completada', 'Completed', 'bg-forest-600 text-white'],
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

export async function StatusBadge({ status, paymentPending, payLater }: { status: BookingStatus; paymentPending?: boolean; payLater?: boolean }) {
  const { t } = await getI18n();
  if (paymentPending && payLater && (status === 'open' || status === 'requested')) return <Badge className="bg-brand-50 text-brand-700">{t('Programada', 'Scheduled')}</Badge>;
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
      <div role="alert" className="flash-in mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
        {tr(error)}
      </div>
    );
  if (ok)
    return (
      <div role="status" className="flash-in mb-4 flex items-center gap-2.5 rounded-xl border border-forest-200 bg-forest-50 px-4 py-3 text-sm font-medium text-forest-600">
        <Icon name="check" className="tick-draw size-5 stroke-[3]" />
        {tr(ok)}
      </div>
    );
  return null;
}

export function Empty({ title, children, href, cta }: { title: string; children?: React.ReactNode; href?: string; cta?: string }) {
  return (
    <div className="card py-8 text-center">
      <svg aria-hidden viewBox="9 8 24 42" className="mx-auto mb-4 h-16 w-auto"><path d="M11 42V20a9.500 9.500 0 0 1 19 0V42Z" className="fill-lamp" /><DoorLeaf className="empty-door fill-hero" knob="fill-brand-900" /></svg>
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
    <div className="min-w-0 rounded-xl bg-white px-4 py-3">
      <div className="text-sm font-medium text-slate-600">{label}</div>
      <div className="mt-0.5 font-display text-2xl font-bold tracking-tight tabular-nums sm:text-3xl">{value}</div>
      {hint && <div className="muted mt-0.5 text-xs">{hint}</div>}
    </div>
  );
}

/** "naki", drawn from one arch. The n is an open door with the light on; it swings when the logo is a link and is hovered. */
export function Logo({ dark = false, className = 'h-10' }: { dark?: boolean; className?: string }) {
  const letters = dark ? 'white' : 'var(--color-forest-600)';
  return (
    <svg role="img" aria-label="Naki" viewBox="0 -17 154 67" className={`w-auto shrink-0 ${className}`}>
      <path d="M11 42V20a9.500 9.500 0 0 1 19 0V42Z" className={dark ? 'fill-hold' : 'fill-lamp'} />
      <g fill={letters}>
        <path d="M0 42V20.500a20.500 20.500 0 0 1 41 0V42H30V20.500a9.500 9.500 0 0 0-19 0V42Z" />
        <path d="M107 17 121 0h14L118 20.500 136 42h-14L107 24ZM141 0h11V42h-11z" />
      </g>
      <g fill="none" stroke={letters} strokeWidth="11"><circle cx="68" cy="21" r="15.500" /><path d="M83.500 0V42M101.500 -16V42" /></g>
      <circle cx="146.500" cy="-9.500" r="6.500" className={dark ? 'fill-hero' : 'fill-brand-600'} />
      <DoorLeaf className={dark ? 'fill-hero' : 'fill-brand-600'} knob={dark ? 'fill-forest-900' : 'fill-white'} />
    </svg>
  );
}

export async function Stars({ value }: { value: number }) {
  const { t } = await getI18n();
  return (
    <span aria-label={`${value.toFixed(1)} ${t('de', 'out of')} 5`} className="text-star">
      {'★'.repeat(Math.round(value))}
      <span className="text-slate-300">{'★'.repeat(5 - Math.round(value))}</span>
    </span>
  );
}

type SP = Promise<Record<string, string | string[] | undefined>>;
/** The message of the last action. `section`: only the message meant for that #section of the page. */
export async function flashFrom(searchParams: SP, section?: string) {
  const sp = await searchParams;
  if ((sp.en ?? undefined) !== section) return {};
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
