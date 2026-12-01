import Link from 'next/link';
import { BookingList } from '@/components/booking-list';
import { Empty, Stat, Stars } from '@/components/ui';
import { formatCLP } from '@/core/pricing';
import { requireMe } from '@/lib/auth';
import { adminOverview, cleanerProfile, disputeQueue, myBookings, myRequests, openJobs } from '@/lib/queries';

export const metadata = { title: 'Inicio' };

export default async function Dashboard() {
  const me = await requireMe();
  const first = (me.fullName || me.email).split(' ')[0];

  if (me.role === 'client') {
    const all = await myBookings(me.id, 'client');
    const toReview = all.filter((b) => b.status === 'submitted');
    const unpaid = all.filter((b) => b.payment_state === 'pending' && ['open', 'requested'].includes(b.status));
    const upcoming = all.filter((b) => ['open', 'requested', 'accepted', 'in_progress'].includes(b.status) && b.payment_state !== 'pending').reverse();
    const spent = all.filter((b) => b.status === 'completed').reduce((s, b) => s + b.total, 0);
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="h1">Hola, {first}</h1>
          <Link href="/app/reservas/nueva" className="btn-primary">+ Nueva limpieza</Link>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Por aprobar" value={toReview.length} hint="Revisa las fotos y aprueba" />
          <Stat label="Próximas" value={upcoming.length} />
          <Stat label="En revisión" value={all.filter((b) => b.status === 'disputed').length} />
          <Stat label="Pagado" value={formatCLP(spent)} hint="Limpiezas completadas" />
        </div>
        {toReview.length > 0 && (
          <section>
            <h2 className="mb-2 font-semibold">Necesitan tu aprobación</h2>
            <BookingList items={toReview} perspective="client" />
          </section>
        )}
        {unpaid.length > 0 && (
          <section>
            <h2 className="mb-2 font-semibold">Falta confirmar el pago</h2>
            <BookingList items={unpaid} perspective="client" />
          </section>
        )}
        <section>
          <h2 className="mb-2 font-semibold">Próximas limpiezas</h2>
          {upcoming.length ? <BookingList items={upcoming} perspective="client" /> : <Empty title="No tienes limpiezas programadas" href="/app/reservas/nueva" cta="Programar una" />}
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
        <h1 className="h1">Hola, {first}</h1>
        {!verified && (
          <div className="card border-amber-200 bg-amber-50">
            <p className="font-semibold text-amber-900">Completa tu verificación para empezar a recibir trabajos</p>
            <p className="mt-1 text-sm text-amber-800">Necesitamos tu identidad, una selfie, tu certificado de antecedentes y tu cuenta para recibir pagos.</p>
            <Link href="/app/perfil" className="btn mt-3">Ver mi verificación</Link>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Calificación" value={<span className="flex items-center gap-2">{Number(profile?.rating_avg ?? 0).toFixed(1)} <Stars value={Number(profile?.rating_avg ?? 0)} /></span>} hint={`${profile?.rating_count ?? 0} reseñas`} />
          <Stat label="Cumplimiento" value={profile?.reliability_pct == null ? 'Nuevo' : `${profile.reliability_pct}%`} hint={`${profile?.jobs_completed ?? 0} trabajos completados`} />
          <Stat label="Ganado" value={formatCLP(earned)} />
          <Stat label="Disponibles cerca" value={jobs.length} />
        </div>
        {requests.length > 0 && (
          <section>
            <h2 className="mb-2 font-semibold">Solicitudes directas para ti</h2>
            <BookingList items={requests} perspective="cleaner" />
          </section>
        )}
        <section>
          <h2 className="mb-2 font-semibold">Mi agenda</h2>
          {upcoming.length ? <BookingList items={upcoming} perspective="cleaner" /> : <Empty title="No tienes trabajos agendados" href="/app/trabajos" cta="Ver trabajos disponibles" />}
        </section>
        {awaiting.length > 0 && (
          <section>
            <h2 className="mb-2 font-semibold">Esperando aprobación del cliente</h2>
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
      <h1 className="h1">Panel de operación</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Casos abiertos" value={k.disputes} hint={`${cases.filter((c) => c.dispute?.escalated).length} escalados a Soporte`} />
        <Stat label="Buscando limpiador" value={k.open_jobs} />
        <Stat label="En garantía ahora" value={formatCLP(overview.rev.held)} hint="Retenido por el proveedor de pagos" />
        <Stat label="Ingresos Brillo" value={formatCLP(overview.rev.revenue)} hint={`GMV ${formatCLP(k.gmv)}`} />
      </div>
      <section>
        <h2 className="mb-2 font-semibold">Casos</h2>
        {cases.length ? <BookingList items={cases} perspective="staff" /> : <Empty title="Sin casos abiertos" />}
      </section>
      {me.role === 'admin' && overview.payouts.length > 0 && (
        <div className="card flex flex-wrap items-center justify-between gap-3">
          <p>
            <b>{overview.payouts.length}</b> pagos a limpiadores pendientes por {formatCLP(overview.payouts.reduce((s, p) => s + p.amount, 0))}
          </p>
          <Link href="/app/admin" className="btn">Ir a pagos</Link>
        </div>
      )}
    </div>
  );
}
