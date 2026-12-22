import Link from 'next/link';
import { BookingList } from '@/components/booking-list';
import { Empty, Stat, Stars } from '@/components/ui';
import { formatCLP } from '@/core/pricing';
import { requireMe } from '@/lib/auth';
import { adminOverview, cleanerProfile, disputeQueue, myBookings, myRequests, openJobs } from '@/lib/queries';
import { getI18n } from '@/lib/i18n/server';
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
    const unpaid = all.filter((b) => b.payment_state === 'pending' && ['open', 'requested'].includes(b.status));
    const upcoming = all.filter((b) => ['open', 'requested', 'accepted', 'in_progress'].includes(b.status) && b.payment_state !== 'pending').reverse();
    const spent = all.filter((b) => b.status === 'completed').reduce((s, b) => s + b.total, 0);
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="h1">{t('Hola', 'Hi')}, {first}</h1>
          <Link href="/app/reservas/nueva" className="btn-primary">+ {t('Nueva limpieza', 'New cleaning')}</Link>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label={t('Por aprobar', 'To approve')} value={toReview.length} hint={t('Revisa las fotos y aprueba', 'Check the photos and approve')} />
          <Stat label={t('Próximas', 'Upcoming')} value={upcoming.length} />
          <Stat label={t('En revisión', 'Under review')} value={all.filter((b) => b.status === 'disputed').length} />
          <Stat label={t('Pagado', 'Paid')} value={formatCLP(spent)} hint={t('Limpiezas completadas', 'Completed cleanings')} />
        </div>
        <CalendarNotice userId={me.id} />
        {toReview.length > 0 && (
          <section>
            <h2 className="mb-2 font-semibold">{t('Necesitan tu aprobación', 'Need your approval')}</h2>
            <BookingList items={toReview} perspective="client" />
          </section>
        )}
        {unpaid.length > 0 && (
          <section>
            <h2 className="mb-2 font-semibold">{t('Falta confirmar el pago', 'Payment not confirmed yet')}</h2>
            <BookingList items={unpaid} perspective="client" />
          </section>
        )}
        <section>
          <h2 className="mb-2 font-semibold">{t('Próximas limpiezas', 'Upcoming cleanings')}</h2>
          {upcoming.length ? <BookingList items={upcoming} perspective="client" /> : <Empty title={t('No tienes limpiezas programadas', 'You have no cleanings scheduled')} href="/app/reservas/nueva" cta={t('Programar una', 'Schedule one')} />}
        </section>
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
      <div className="space-y-6">
        <h1 className="h1">{t('Hola', 'Hi')}, {first}</h1>
        {!verified && (
          <div className="card border-amber-200 bg-amber-50">
            <p className="font-semibold text-amber-900">{t('Completa tu verificación para empezar a recibir trabajos', 'Complete your verification to start getting jobs')}</p>
            <p className="mt-1 text-sm text-amber-800">{t('Necesitamos tu identidad, una selfie, tu certificado de antecedentes y tu cuenta para recibir pagos.', 'We need your ID, a selfie, your background check certificate and your payout account.')}</p>
            <Link href="/app/perfil" className="btn mt-3">{t('Ver mi verificación', 'See my verification')}</Link>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label={t('Calificación', 'Rating')} value={<span className="flex items-center gap-2">{Number(profile?.rating_avg ?? 0).toFixed(1)} <Stars value={Number(profile?.rating_avg ?? 0)} /></span>} hint={`${profile?.rating_count ?? 0} ${t('reseñas', 'reviews')}`} />
          <Stat label={t('Cumplimiento', 'Reliability')} value={profile?.reliability_pct == null ? t('Nuevo', 'New') : `${profile.reliability_pct}%`} hint={`${profile?.jobs_completed ?? 0} ${t('trabajos completados', 'jobs completed')}`} />
          <Stat label={t('Ganado', 'Earned')} value={formatCLP(earned)} />
          <Stat label={t('Disponibles cerca', 'Available nearby')} value={jobs.length} />
        </div>
        {requests.length > 0 && (
          <section>
            <h2 className="mb-2 font-semibold">{t('Solicitudes directas para ti', 'Direct requests for you')}</h2>
            <BookingList items={requests} perspective="cleaner" />
          </section>
        )}
        <section>
          <h2 className="mb-2 font-semibold">{t('Mi agenda', 'My schedule')}</h2>
          {upcoming.length ? <BookingList items={upcoming} perspective="cleaner" /> : <Empty title={t('No tienes trabajos agendados', 'You have no jobs scheduled')} href="/app/trabajos" cta={t('Ver trabajos disponibles', 'See available jobs')} />}
        </section>
        {awaiting.length > 0 && (
          <section>
            <h2 className="mb-2 font-semibold">{t('Esperando aprobación del cliente', 'Waiting for client approval')}</h2>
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
    <div className="space-y-6">
      <h1 className="h1">{t('Panel de operación', 'Operations dashboard')}</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('Casos abiertos', 'Open cases')} value={k.disputes} hint={`${cases.filter((c) => c.dispute?.escalated).length} ${t('escalados a Soporte', 'escalated to Support')}`} />
        <Stat label={t('Buscando limpiador', 'Finding a cleaner')} value={k.open_jobs} />
        <Stat label={t('En garantía ahora', 'In escrow now')} value={formatCLP(overview.rev.held)} hint={t('Retenido por el proveedor de pagos', 'Held by the payment provider')} />
        <Stat label={t('Ingresos Naki', 'Naki revenue')} value={formatCLP(overview.rev.revenue)} hint={`GMV ${formatCLP(k.gmv)}`} />
      </div>
      <section>
        <h2 className="mb-2 font-semibold">{t('Casos', 'Cases')}</h2>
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
