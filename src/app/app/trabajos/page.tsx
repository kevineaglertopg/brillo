import Link from 'next/link';
import { DateTile } from '@/components/booking-list';
import { Badge, Empty, Flash, UsageBadge, flashFrom } from '@/components/ui';
import { formatCLP } from '@/core/pricing';
import { cleaningLabel } from '@/core/types';
import { requireMe } from '@/lib/auth';
import { ConductCard } from '@/components/conduct-card';
import { openJobs } from '@/lib/queries';
import { formatChile } from '@/lib/services/time';
import { bookingAction } from '../reservas/actions';
import { SubmitButton } from '@/components/submit-button';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Trabajos disponibles', 'Available jobs') };
}

export default async function Jobs({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe('cleaner');
  const { t, tr, locale } = await getI18n();
  const jobs = me.verification === 'verified' ? await openJobs(me.id) : [];
  return (
    <div className="space-y-4">
      <h1 className="h1">{t('Trabajos disponibles', 'Available jobs')}</h1>
      <Flash {...await flashFrom(searchParams)} />
      {me.verification === 'verified' && !me.conductOk && <ConductCard accepted={false} at={null} back="/app/trabajos" />}
      {me.verification !== 'verified' ? (
        <Empty title={t('Completa tu verificación para ver trabajos', 'Complete your verification to see jobs')} href="/app/perfil" cta={t('Ir a mi verificación', 'Go to my verification')}>{t('Por seguridad de los anfitriones, solo limpiadores verificados ven las propiedades.', 'For the safety of hosts, only verified cleaners can see properties.')}</Empty>
      ) : jobs.length === 0 ? (
        <Empty title={t('No hay trabajos nuevos en tus comunas', 'No new jobs in your areas')} href="/app/perfil" cta={t('Ampliar mis comunas', 'Add more areas')}>{t('Te avisaremos cuando publiquen uno.', "We'll let you know when one is posted.")}</Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {jobs.map((j) => (
            <article key={j.id} className="card flex flex-col gap-2">
              <div className="flex items-start gap-3">
                <DateTile at={j.starts_at} locale={locale} />
                <div className="flex-1">
                  <h2 className="h2">{j.comuna} <UsageBadge usage={j.usage} /></h2>
                  <p className="text-xs text-slate-500">{formatChile(j.starts_at, { hour: '2-digit', minute: '2-digit' }, locale)}</p>
                </div>
                <div className="text-right">
                  <div className="font-display text-2xl font-bold tabular-nums">{formatCLP(j.cleaner_pay + j.bonus)}</div>
                  {j.bonus > 0 && <Badge className="bg-hold text-ink">+{formatCLP(j.bonus)} {t('urgente', 'urgent')}</Badge>}
                </div>
              </div>
              <p className="text-sm text-slate-600">
                {tr(cleaningLabel(j.cleaning_type as 'turnover' | 'deep', j.usage))} · {j.beds}{t('D', 'bd')}/{j.baths}{t('B', 'ba')} · {j.sqm} m² · ~{t(String(j.duration).replace('.', ','), String(j.duration))} h
                {j.extras?.length > 0 && ` · ${j.extras.length} extra(s)`}
              </p>
              <p className="text-xs text-slate-500">{t('La dirección exacta se muestra al aceptar.', 'The exact address is shown once you accept.')}</p>
              <div className="mt-auto flex gap-2 pt-2">
                <form action={bookingAction} className="flex-1">
                  <input type="hidden" name="bookingId" value={j.id} />
                  <input type="hidden" name="type" value="accept" />
                  <SubmitButton className="btn-primary w-full">{t('Aceptar', 'Accept')}</SubmitButton>
                </form>
                <Link href={`/app/reservas/${j.id}`} className="btn flex-1">{t('Ver detalle', 'View details')}</Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
