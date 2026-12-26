import Link from 'next/link';
import { BookingList } from '@/components/booking-list';
import { Icon } from '@/components/icon';
import { Empty, Stat, Stars } from '@/components/ui';
import { formatCLP } from '@/core/pricing';
import { requireMe } from '@/lib/auth';
import { isPayLater } from '@/core/pay-later';
import { adminOverview, cleanerProfile, disputeQueue, myBookings, myRequests, openJobs, platformSettings } from '@/lib/queries';
import { getI18n } from '@/lib/i18n/server';
import { HomeHero } from '@/components/home-hero';
import { CalendarNotice } from './calendario/notice';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Inicio', 'Home') };
}

export default async function Dashboard() {
  const me = await requireMe();
  const first = (me.fullName || me.email).split(' ')[0];
  const { t } = await getI18n();

  if (me.role === 'client') {
    const all = await myBookings(me.id, 'client');
    const toReview = all.filter((b) => b.status === 'submitted');
    const settings = await platformSettings();
    const now = new Date();
    const pending = all.filter((b) => b.payment_state === 'pending' && ['open', 'requested'].includes(b.status)).reverse();
    const scheduled = pending.filter((b) => isPayLater(b.starts_at, now, settings));
    const unpaid = pending.filter((b) => !scheduled.includes(b));
    const upcoming = all.filter((b) => ['open', 'requested', 'accepted', 'in_progress'].includes(b.status) && b.payment_state !== 'pending').reverse();
    const spent = all.filter((b) => b.status === 'completed').reduce((s, b) => s + b.total, 0);
    return (
      <div className="space-y-7 sm:space-y-8">
        <HomeHero name={first} next={upcoming[0]}>
          <Link href="/app/reservas/nueva" className="btn-primary max-sm:w-full"><Icon name="plus" />{t('Nueva limpieza', 'New cleaning')}</Link>
        </HomeHero>
        {toReview.length > 0 && (
          <section className="rounded-2xl bg-hold p-4 sm:p-5">
            <h2 className="h1 text-2xl sm:text-3xl">{t('Necesitan tu aprobación', 'Need your approval')}</h2>
            <p className="mb-4 mt-1">{t('Revisa las fotos y aprueba para liberar el pago.', 'Check the photos and approve to release the payment.')}</p>
            <BookingList items={toReview} perspective="client" />
          </section>
        )}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          <Stat label={t('Por aprobar', 'To approve')} value={toReview.length} />
          <Stat label={t('Próximas', 'Upcoming')} value={upcoming.length} />
          <Stat label={t('En revisión', 'Under review')} value={all.filter((b) => b.status === 'disputed').length} />
          <Stat label={t('Pagado', 'Paid')} value={formatCLP(spent)} hint={t('Limpiezas completadas', 'Completed cleanings')} />
        </div>
        <CalendarNotice userId={me.id} />
        {unpaid.length > 0 && (
          <section>
            <h2 className="mb-2 h2">{t('Falta confirmar el pago', 'Payment not confirmed yet')}</h2>
            <BookingList items={unpaid} perspective="client" />
          </section>
        )}
        {(upcoming.length > 0 || scheduled.length === 0) && <section>
          <h2 className="mb-2 h2">{t('Próximas limpiezas', 'Upcoming cleanings')}</h2>
          {upcoming.length ? <BookingList items={upcoming} perspective="client" /> : <Empty title={t('No tienes limpiezas programadas', 'You have no cleanings scheduled')} href="/app/reservas/nueva" cta={t('Programar una', 'Schedule one')} />}
        </section>}
        {scheduled.length > 0 && (
          <section>
            <h2 className="h2">{t('Programadas, se pagan más adelante', 'Scheduled, paid later')}</h2>
            <p className="muted mb-2 text-sm">{t(`Te pediremos el pago ${settings.authorizeDaysBefore} días antes de cada una. Los limpiadores las ven cuando están pagadas.`, `We'll ask for the payment ${settings.authorizeDaysBefore} days before each one. Cleaners see them once they are paid.`)}</p>
            <BookingList items={scheduled} perspective="client" />
          </section>
        )}
      </div>
    );
  }

  if (me.role === 'cleaner') {
    const [profile, mine, requests, jobs] = await Promise.all([cleanerProfile(me.id), myBookings(me.id, 'cleaner'), myRequests(me.id), openJobs(me.id)]);
    const verified = profile?.verification_status === 'verified';
    const earned = mine.filter((b) => b.status === 'completed').reduce((s, b) => s + b.cleaner_pay + b.bonus, 0);
    const upcoming = mine.filter((b) => ['accepted', 'in_progress'].includes(b.status)).reverse();
    const awaiting = mine.filter((b) => ['submitted', 'disputed'].includes(b.status));
    return (
      <div className="space-y-7 sm:space-y-8">
        <HomeHero name={first} next={upcoming[0]} dark />
        {!verified && (
          <div className="card border-hold bg-hold-100">
            <p className="font-semibold text-ink">{t('Completa tu verificación para empezar a recibir trabajos', 'Complete your verification to start getting jobs')}</p>
            <p className="mt-1 text-sm text-slate-700">{t('Necesitamos tu identidad, una selfie, tus referencias y tu cuenta para recibir pagos.', 'We need your ID, a selfie, your references and your payout account.')}</p>
            <Link href="/app/perfil" className="btn mt-3">{t('Ver mi verificación', 'See my verification')}</Link>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          <Stat label={t('Calificación', 'Rating')} value={<span className="flex items-center gap-2">{Number(profile?.rating_avg ?? 0).toFixed(1)} <span className="text-base"><Stars value={Number(profile?.rating_avg ?? 0)} /></span></span>} hint={`${profile?.rating_count ?? 0} ${t('reseñas', 'reviews')}`} />
          <Stat label={t('Cumplimiento', 'Reliability')} value={profile?.reliability_pct == null ? t('Nuevo', 'New') : `${profile.reliability_pct}%`} hint={`${profile?.jobs_completed ?? 0} ${t('trabajos completados', 'jobs completed')}`} />
          <Stat label={t('Ganado', 'Earned')} value={formatCLP(earned)} />
          <Stat label={t('Disponibles cerca', 'Available nearby')} value={jobs.length} />
        </div>
        {requests.length > 0 && (
          <section>
            <h2 className="mb-2 h2">{t('Solicitudes directas para ti', 'Direct requests for you')}</h2>
            <BookingList items={requests} perspective="cleaner" />
          </section>
        )}
        <section>
          <h2 className="mb-2 h2">{t('Mi agenda', 'My schedule')}</h2>
          {upcoming.length ? <BookingList items={upcoming} perspective="cleaner" /> : <Empty title={t('No tienes trabajos agendados', 'You have no jobs scheduled')} href="/app/trabajos" cta={t('Ver trabajos disponibles', 'See available jobs')} />}
        </section>
        {awaiting.length > 0 && (
          <section>
            <h2 className="mb-2 h2">{t('Esperando aprobación del cliente', 'Waiting for client approval')}</h2>
            <BookingList items={awaiting} perspective="cleaner" />
          </section>
        )}
      </div>
    );
  }

  // staff
  const [overview, cases] = await Promise.all([adminOverview(), disputeQueue(me.id)]);
  const k = overview.kpi;
  return (
    <div className="space-y-8">
      <h1 className="h1">{t('Panel de operación', 'Operations dashboard')}</h1>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <Stat label={t('Casos abiertos', 'Open cases')} value={k.disputes} hint={`${cases.filter((c) => c.dispute?.escalated).length} ${t('escalados a Soporte', 'escalated to Support')}`} />
        <Stat label={t('Buscando limpiador', 'Finding a cleaner')} value={k.open_jobs} />
        <Stat label={t('En garantía ahora', 'In escrow now')} value={formatCLP(overview.rev.held)} hint={t('Retenido por el proveedor de pagos', 'Held by the payment provider')} />
        <Stat label={t('Ingresos Naki', 'Naki revenue')} value={formatCLP(overview.rev.revenue)} hint={`GMV ${formatCLP(k.gmv)}`} />
      </div>
      <section>
        <h2 className="mb-2 h2">{t('Casos', 'Cases')}</h2>
        {cases.length ? <BookingList items={cases} perspective="staff" /> : <Empty title={t('Sin casos abiertos', 'No open cases')} />}
      </section>
      {me.role === 'admin' && overview.payouts.length > 0 && (
        <div className="card flex flex-wrap items-center justify-between gap-3">
          <p>
            <b>{overview.payouts.length}</b> {t('pagos a limpiadores pendientes por', 'pending cleaner payouts totaling')} {formatCLP(overview.payouts.reduce((s, p) => s + p.amount, 0))}
          </p>
          <Link href="/app/admin" className="btn">{t('Ir a pagos', 'Go to payouts')}</Link>
        </div>
      )}
    </div>
  );
}
