import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, Flash, PAYMENT, Reliability, StatusBadge, Stars, flashFrom } from '@/components/ui';
import { DEFAULT_SETTINGS, computeSettlement, formatCLP, isNoShow, isPayLater, isUnfinished, payLaterDates, type BookingStatus, type PlatformSettings } from '@/core';
import { requireMe, type Me } from '@/lib/auth';
import { bookingDetail, pendingTransfer } from '@/lib/queries';
import { feeLabel } from '@/components/fee';
import { cleaningLabel } from '@/core/types';
import { transferDetails } from '@/lib/payments/transfer';
import { loadSettings } from '@/lib/services/bookings';
import { formatChile } from '@/lib/services/time';
import { photoUrls } from '@/lib/storage';
import { getSql } from '@/lib/db/postgres';
import { asService } from '@/lib/db/sql';
import { bookingAction, disputeMessageAction, messageAction, toggleTaskAction } from '../actions';
import { Icon, Tick } from '@/components/icon';
import { PhotoUpload } from './photo-upload';
import { Confirm } from '@/components/confirm';
import { ConductReminder } from '@/components/conduct';
import { ConductCard } from '@/components/conduct-card';
import { conductTexts } from '@/core/conduct';
import { RecordBadge } from '@/components/vetting';
import { OUTCOMES, cleanerPromise, damageCovered, ownCleanerNotice, type Outcome } from '@/core/damage-policy';
import { CLIENT_REPORT_DAYS, INCIDENT_KINDS, INCIDENT_KINDS_EN, KINDS_BY_ROLE } from '@/lib/services/safety';
import { bookingIncidents } from '@/lib/queries';
import { reportIncidentAction } from '../actions';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Reserva', 'Booking') };
}

const REASONS: Record<string, [string, string]> = {
  incomplete: ['Limpieza incompleta', 'Incomplete cleaning'],
  quality: ['Calidad deficiente', 'Poor quality'],
  damage: ['Daños a la propiedad', 'Damage to the property'],
  missing_item: ['Falta un objeto (posible robo)', 'Something is missing (possible theft)'],
  no_show: ['No se presentó', "Didn't show up"],
  late: ['Llegó tarde / no terminó a tiempo', "Late / didn't finish on time"],
  other: ['Otro', 'Other'],
};
const STEPS: [string, string, BookingStatus[]][] = [
  ['Pagada', 'Paid', ['open', 'requested', 'accepted', 'in_progress', 'submitted', 'disputed', 'completed']],
  ['Confirmada', 'Confirmed', ['accepted', 'in_progress', 'submitted', 'disputed', 'completed']],
  ['En curso', 'In progress', ['in_progress', 'submitted', 'disputed', 'completed']],
  ['Revisión', 'Review', ['submitted', 'disputed', 'completed']],
  ['Pago liberado', 'Paid out', ['completed']],
];

type Detail = NonNullable<Awaited<ReturnType<typeof bookingDetail>>>;

export default async function BookingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const me = await requireMe();
  const { t, tr, locale } = await getI18n();
  const fmt = (x: Date | string, o?: Intl.DateTimeFormatOptions) => formatChile(x, o, locale);
  const d = await bookingDetail(me.id, id);
  if (!d) notFound();
  const { b } = d;
  const settings = await asService(getSql(), loadSettings);
  const urls = await photoUrls(d.photos.map((p) => p.storage_path));
  const flash = await flashFrom(searchParams);
  const isClient = b.client_id === me.id;
  const isCleaner = b.cleaner_id === me.id;
  const isStaff = me.role === 'support' || me.role === 'admin';
  const unpaid = b.payment_state === 'pending';
  const payLater = isPayLater(b.starts_at, new Date(), settings);
  const transfer = isClientOf(b, me.id) && unpaid ? await pendingTransfer(b.id) : null;
  const incidents = isClient || isCleaner || isStaff ? await bookingIncidents(me.id, b.id) : [];
  const done = d.tasks.filter((t) => t.done).length;
  const progress = d.tasks.length ? Math.round((100 * done) / d.tasks.length) : 0;

  return (
    <div className="space-y-5">
      <div>
        <Link href="/app/reservas" className="text-sm text-slate-500 hover:underline">← {t('Reservas', 'Bookings')}</Link>
        <div className="mt-2 flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="h1">{b.property_name}</h1>
            <p className="muted text-sm">
              {b.code} · {fmt(b.starts_at, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
              {b.deadline_at && ` · ${t('terminar antes de las', 'finish by')} ${fmt(b.deadline_at, { hour: '2-digit', minute: '2-digit' })}`}
            </p>
          </div>
          <StatusBadge status={b.status} paymentPending={unpaid} payLater={payLater} />
        </div>
      </div>
      <Flash {...flash} />

      {!['cancelled', 'refunded'].includes(b.status) && (
        <ol className="grid grid-cols-5 gap-1 text-xs font-semibold leading-tight text-slate-500 sm:text-sm">
          {STEPS.map(([es, en, states]) => {
            const on = !unpaid && states.includes(b.status);
            return (
              <li key={es} className={on ? 'text-ink' : ''}>
                <div className={`mb-1.5 h-2.5 rounded-sm ${!on ? 'bg-slate-200' : b.status === 'completed' ? 'bg-forest-600' : 'bg-hold'}`} />
                {t(es, en)}
              </li>
            );
          })}
        </ol>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          {transfer && <TransferPanel id={b.id} code={b.code} amount={transfer.amount} />}
          <ActionPanel transferPending={!!transfer} payDates={payLater ? payLaterDates(b.starts_at, settings) : null} d={d} me={me} isClient={isClient} isCleaner={isCleaner} isStaff={isStaff} settings={settings} />
          <IncidentPanel b={b} isClient={isClient} isCleaner={isCleaner} incidents={incidents} />

          {d.access && (isCleaner || isClient || isStaff) && (
            <section className="card border-brand-200 bg-brand-50">
              <h2 className="h2 flex items-center gap-2"><Icon name="key" /> {t('Acceso a la propiedad', 'Property access')}</h2>
              <p className="mt-1 text-sm"><b>{d.access.address}</b></p>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{d.access.instructions}</p>
              {isCleaner && <p className="mt-2 text-xs text-slate-500">{t('Visible solo para ti mientras la reserva esté activa. No compartas la dirección ni los códigos con nadie y no hagas copias de llaves: cada acceso queda registrado.', 'Visible only to you while the booking is active. Don’t share the address or codes with anyone and don’t copy keys: every access is on record.')}</p>}
            </section>
          )}

          {(b.notes || b.property_notes) && (
            <section className="card">
              <h2 className="h2">{t('Instrucciones', 'Instructions')}</h2>
              {b.property_notes && <p className="mt-1 text-sm text-slate-700">{b.property_notes}</p>}
              {b.notes && <p className="mt-1 text-sm text-slate-700">{b.notes}</p>}
            </section>
          )}

          <section id="checklist" className="card scroll-mt-24">
            <div className="flex items-center justify-between gap-3">
              <h2 className="h2">Checklist</h2>
              <span className="text-sm text-slate-500">{done}/{d.tasks.length} · {progress}%</span>
            </div>
            <div className="mt-2"><Flash {...await flashFrom(searchParams, 'checklist')} /></div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-forest-500 transition-[width] duration-700" style={{ width: `${progress}%` }} /></div>
            <div className="mt-3 space-y-2">
              {Object.entries(Object.groupBy(d.tasks, (t) => t.zone)).map(([zone, tasks]) => (
                <details key={zone} open={isCleaner && b.status === 'in_progress'} className="rounded-xl border border-slate-200">
                  <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm font-semibold">
                    <span className="flex-1">{tr(zone)}</span>
                    <span className="text-xs text-slate-500">{tasks!.filter((t) => t.done).length}/{tasks!.length}</span>
                  </summary>
                  <ul className="px-3 pb-2">
                    {tasks!.map((task) => (
                      <li key={task.id} className="flex items-center gap-2 border-t border-slate-100 py-1.5 text-sm">
                        {isCleaner && b.status === 'in_progress' ? (
                          <form action={toggleTaskAction} className="contents">
                            <input type="hidden" name="bookingId" value={b.id} />
                            <input type="hidden" name="taskId" value={task.id} />
                            <input type="hidden" name="done" value={task.done ? '0' : '1'} />
                            <button aria-pressed={task.done} className={`grid size-6 shrink-0 place-items-center rounded-md border ${task.done ? 'border-forest-600 bg-forest-600 text-white' : 'border-slate-300'}`} aria-label={`${task.done ? t('Desmarcar', 'Untick') : t('Marcar', 'Tick')}: ${tr(task.label)}`}>{task.done ? '✓' : ''}</button>
                          </form>
                        ) : (
                          <span className={`grid size-5 shrink-0 place-items-center rounded text-xs ${task.done ? 'bg-forest-600 text-white' : 'border border-slate-300'}`}>{task.done ? '✓' : ''}</span>
                        )}
                        <span className={task.done ? 'text-slate-400 line-through' : ''}>{tr(task.label)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="h2 flex-1">{t('Fotos', 'Photos')}</h2>
              {isCleaner && ['accepted', 'in_progress'].includes(b.status) && (
                <>
                  <PhotoUpload bookingId={b.id} kind="before" label={t('Antes', 'Before')} />
                  <PhotoUpload bookingId={b.id} kind="after" label={t('Después', 'After')} />
                </>
              )}
              {isClient && ['submitted', 'disputed'].includes(b.status) && <PhotoUpload bookingId={b.id} kind="issue" label={t('Foto del problema', 'Photo of the problem')} />}
            </div>
            {d.photos.length ? (
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {d.photos.map((p) => (
                  <figure key={p.id} className="overflow-hidden rounded-xl border border-slate-200">
                    {urls[p.storage_path] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <a href={urls[p.storage_path]} target="_blank" rel="noreferrer"><img src={urls[p.storage_path]} alt={{ before: t('Foto del antes', 'Before photo'), after: t('Foto del después', 'After photo'), issue: t('Foto del reclamo', 'Claim photo') }[p.kind]} className="aspect-[3/2] w-full object-cover" /></a>
                    ) : <div className="aspect-[3/2] bg-slate-100" />}
                    <figcaption className="px-2 py-1 text-[11px] text-slate-500">{{ before: t('Antes', 'Before'), after: t('Después', 'After'), issue: t('Reclamo', 'Claim') }[p.kind]} · {fmt(p.created_at, { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}</figcaption>
                  </figure>
                ))}
              </div>
            ) : (
              <p className="muted mt-2 text-sm">{t('Aún no hay fotos.', 'No photos yet.')}</p>
            )}
          </section>

          {d.thread.length > 0 && (
            <section id="caso" className="card scroll-mt-24">
              <h2 className="h2">{t('Caso', 'Case')}: {REASONS[b.dispute?.reason] ? t(...REASONS[b.dispute?.reason]) : t('Reclamo', 'Claim')}</h2>
              <ol className="mt-3 space-y-3 border-l-2 border-slate-200 pl-4">
                {d.thread.map((m, i) => (
                  <li key={i} className="text-sm">
                    <div className="text-xs text-slate-500">
                      <b className="text-ink">{{ client: t('Cliente', 'Client'), cleaner: t('Limpiador', 'Cleaner'), support: t('Soporte', 'Support'), system: t('Sistema', 'System') }[m.author_role as string]}</b> · {fmt(m.created_at)}
                      {m.refund_pct != null && <Badge className="ml-2 bg-amber-100 text-amber-800">{m.kind === 'resolution' ? t('Cierre', 'Closed at') : t('Propone', 'Proposes')} {m.refund_pct}% {t('reembolso', 'refund')}</Badge>}
                    </div>
                    {m.body && <p className="mt-0.5 whitespace-pre-line">{tr(m.body)}</p>}
                  </li>
                ))}
              </ol>
              <div className="mt-3"><Flash {...await flashFrom(searchParams, 'caso')} /></div>
              {b.status === 'disputed' && (
                <form action={disputeMessageAction} className="mt-3 flex gap-2">
                  <input type="hidden" name="bookingId" value={b.id} />
                  <input name="body" className="input" placeholder={t('Agregar comentario o evidencia al caso…', 'Add a comment or evidence to the case…')} required minLength={2} maxLength={2000} />
                  <button className="btn">{t('Enviar', 'Send')}</button>
                </form>
              )}
            </section>
          )}

          {(isClient || isCleaner || isStaff) && b.cleaner_id && (
            <section id="chat" className="card scroll-mt-24">
              <h2 className="h2">{t('Mensajes', 'Messages')}</h2>
              <div className="mt-2"><Flash {...await flashFrom(searchParams, 'chat')} /></div>
              <div className="mt-2 flex max-h-72 flex-col gap-2 overflow-y-auto rounded-xl bg-slate-50 p-2">
                {d.messages.length ? d.messages.map((m) => (
                  <div key={m.id} className={`max-w-[85%] rounded-xl border px-3 py-1.5 text-sm ${m.author_id === me.id ? 'self-end border-brand-200 bg-brand-50' : 'border-slate-200 bg-white'}`}>
                    <div className="text-[10px] text-slate-500">{m.author} · {fmt(m.created_at, { hour: '2-digit', minute: '2-digit' })}</div>
                    {m.body}
                  </div>
                )) : <p className="muted p-2 text-sm">{t('Sin mensajes.', 'No messages.')}</p>}
              </div>
              {!isStaff && settings.maskContactsInChat && <p className="mt-2 text-[11px] text-slate-500">{t('Por seguridad, los teléfonos, correos y enlaces de WhatsApp se ocultan. Coordina todo por aquí: así el pago y la garantía te protegen. Si es urgente, escribe a Soporte.', 'For safety, phone numbers, emails and WhatsApp links are hidden. Coordinate everything here so the payment and the guarantee protect you. If it is urgent, write to Support.')}</p>}
              {b.status !== 'cancelled' && (
                <form action={messageAction} className="mt-2 flex gap-2">
                  <input type="hidden" name="bookingId" value={b.id} />
                  <input name="body" className="input" placeholder={t('Escribe un mensaje…', 'Write a message…')} required maxLength={2000} />
                  <button className="btn">{t('Enviar', 'Send')}</button>
                </form>
              )}
            </section>
          )}
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24">
          <section className="card space-y-2 text-sm">
            <h2 className="h2">{t('Detalle', 'Details')}</h2>
            <Row k={t('Tipo', 'Type')} v={`${tr(cleaningLabel(b.cleaning_type, b.usage))}${b.usage === 'home' ? t(' · Hogar', ' · Home') : b.usage === 'office' ? t(' · Oficina', ' · Office') : t(' · Arriendo corto', ' · Short-term rental')}`} />
            <Row k={t('Propiedad', 'Property')} v={`${tr(b.kind)} · ${b.beds}${t('D', 'bd')}/${b.baths}${t('B', 'ba')} · ${b.sqm} m² · ${b.comuna}`} />
            <Row k={t('Duración estimada', 'Estimated duration')} v={`${t(String(b.price.durationHours).replace('.', ','), String(b.price.durationHours))} h`} />
            <Row k={t('Cliente', 'Client')} v={b.client_name} />
            <Row k={t('Limpiador', 'Cleaner')} v={b.cleaner_name ? <span>{b.cleaner_name} {b.cleaner_rating > 0 && <Stars value={Number(b.cleaner_rating)} />} <Reliability pct={b.cleaner_reliability} />{b.cleaner_record_checked && <> <RecordBadge /></>}</span> : b.mode === 'market' ? (payLater && unpaid ? t('Se busca al pagar', 'Once it is paid') : t('Buscando…', 'Searching…')) : '—'} />
            {b.extras?.length > 0 && <Row k="Extras" v={b.extras.length} />}
          </section>

          <section className="card space-y-2 text-sm">
            <h2 className="h2">{t('Pago', 'Payment')}</h2>
            {unpaid ? (
              <Badge className={b.status === 'cancelled' ? 'bg-slate-200 text-slate-700' : 'bg-orange-100 text-orange-800'}>{b.status === 'cancelled' ? t('No se cobró nada', 'Nothing was charged') : t(...PAYMENT.pending)}</Badge>
            ) : (
              <Badge className={b.payment_state === 'authorized' ? 'bg-hold text-ink' : 'bg-forest-100 text-forest-600'}>{PAYMENT[b.payment_state] ? t(...PAYMENT[b.payment_state]) : b.payment_state}</Badge>
            )}
            {(isClient || isStaff) && (
              <>
                <Row k={t('Servicio', 'Service')} v={formatCLP(b.price.service)} />
                <Row k={feeLabel(b.price, t)} v={formatCLP(b.price.fee)} />
                <Row k={<b>Total</b>} v={<b>{formatCLP(b.total)}</b>} />
              </>
            )}
            {(isCleaner || isStaff || (me.role === 'cleaner' && b.status === 'open')) && (
              <>
                <Row k={isCleaner || me.role === 'cleaner' ? t('Tu pago', 'Your pay') : t('Pago al limpiador (sin reclamos)', 'Cleaner payout (no claims)')} v={<b>{formatCLP(b.cleaner_pay + b.bonus)}</b>} />
                {b.bonus > 0 && <Row k={t('Incluye bono', 'Includes bonus')} v={formatCLP(b.bonus)} />}
                {b.price.commissionReason && <Row k={t('Comisión reducida', 'Reduced commission')} v={`${Math.round(b.price.commissionPct * 100)}% · ${tr(b.price.commissionReason)}`} />}
              </>
            )}
            {b.tip > 0 && <Row k={t('Propina', 'Tip')} v={formatCLP(b.tip)} />}
            {b.status === 'submitted' && b.review_deadline && (
              <p className="rounded-xl bg-amber-50 p-2 text-xs text-amber-800">{t('Se libera automáticamente el', 'Released automatically on')} {fmt(b.review_deadline)} {t('si no hay reclamo.', 'if there is no claim.')}</p>
            )}
            {d.ledger.length > 0 && (
              <details className="pt-1">
                <summary className="cursor-pointer text-xs font-semibold text-slate-600">{t('Ver movimientos', 'View transactions')}</summary>
                <ul className="mt-2 space-y-1 text-xs">
                  {d.ledger.map((l, i) => (
                    <li key={i} className="flex justify-between gap-2"><span className="text-slate-600">{tr(l.description)}</span><span className="tabular-nums">{formatCLP(l.amount)}</span></li>
                  ))}
                </ul>
              </details>
            )}
          </section>

          {d.review && (
            <section className="card text-sm">
              <h2 className="h2">{t('Reseña', 'Review')}</h2>
              <Stars value={d.review.rating} />
              {d.review.comment && <p className="mt-1 text-slate-700">“{d.review.comment}”</p>}
            </section>
          )}

          <section className="card">
            <h2 className="h2">{t('Historial', 'History')}</h2>
            <ol className="mt-2 space-y-2 border-l-2 border-slate-200 pl-3 text-xs">
              {d.events.map((e, i) => (
                <li key={i}><span className="text-slate-500">{fmt(e.created_at)}</span><br />{tr(e.text)}</li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}

function isClientOf(b: Record<string, any>, uid: string) {
  return b.client_id === uid;
}

async function TransferPanel({ id, code, amount }: { id: string; code: string; amount: number }) {
  const { t, tr } = await getI18n();
  const td = transferDetails();
  const rows: [string, string][] = [
    [t('Banco', 'Bank'), tr(td.bank)], [t('Tipo de cuenta', 'Account type'), tr(td.accountType)], [t('Número', 'Number'), td.accountNumber], [t('Titular', 'Account holder'), tr(td.holder)], ['RUT', td.rut], [t('Correo', 'Email'), td.email],
    [t('Monto exacto', 'Exact amount'), formatCLP(amount)], [t('Comentario / asunto', 'Comment / reference'), code],
  ];
  return (
    <section className="card border-amber-300 bg-amber-50">
      <h2 className="h2">{t('Transfiere para confirmar tu reserva', 'Send a transfer to confirm your booking')}</h2>
      <p className="mt-1 text-sm text-slate-700">{t('Usa el código', 'Use the code')} <b>{code}</b> {t('en el comentario de la transferencia. Publicamos la reserva apenas confirmemos el pago.', 'in the transfer comment. We publish the booking as soon as we confirm the payment.')}</p>
      {td.demo && <p className="mt-2 text-xs font-semibold text-amber-800">{t('Datos de ejemplo (demostración): no transfieras dinero real.', 'Sample details (demo): don’t send real money.')}</p>}
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents"><dt className="text-slate-500">{k}</dt><dd className="font-semibold">{v}</dd></div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-slate-600">{t('¿Prefieres tarjeta?', 'Prefer a card?')} <Link href={`/app/reservas/${id}/pagar`} className="underline">{t('Paga con tarjeta', 'Pay by card')}</Link> {t('y anulamos la transferencia pendiente.', 'and we cancel the pending transfer.')}</p>
    </section>
  );
}

function Row({ k, v }: { k: React.ReactNode; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-slate-500">{k}</span>
      <span className="text-right">{v}</span>
    </div>
  );
}

function Hidden({ id, type }: { id: string; type: string }) {
  return (
    <>
      <input type="hidden" name="bookingId" value={id} />
      <input type="hidden" name="type" value={type} />
    </>
  );
}

async function ActionPanel({ transferPending, payDates, d, me, isClient, isCleaner, isStaff, settings }: {
  /** set while it is too early to hold the payment */
  payDates: { payFrom: Date; payBy: Date } | null;
  transferPending: boolean; d: Detail; me: Me; isClient: boolean; isCleaner: boolean; isStaff: boolean; settings: PlatformSettings;
}) {
  const { reviewHours, freeCancelHours, lateCancelPct, minBeforePhotos } = settings;
  const { b } = d;
  const { t, locale } = await getI18n();
  const fmt = (x: Date | string) => formatChile(x, undefined, locale);
  const hoursLeft = (new Date(b.starts_at).getTime() - Date.now()) / 3_600_000;
  const dispute = b.dispute as null | { proposal: { by: string; refundPct: number }; escalated: boolean; detail: string };
  const panels: React.ReactNode[] = [];
  const befores = d.photos.filter((p) => p.kind === 'before').length;
  const now = new Date();
  // photos taken around the start show that the cleaner was there even without a check-in
  const arrived = d.photos.some((p) => p.kind !== 'issue' && new Date(p.created_at).getTime() >= new Date(b.starts_at).getTime() - settings.checkInEarlyMinutes * 60_000);
  const noShow = isNoShow({ status: b.status, startsAt: b.starts_at }, now, settings, arrived);
  const unfinished = isUnfinished({ status: b.status, startsAt: b.starts_at, checkedInAt: b.checked_in_at, price: b.price }, now, settings);

  // ── client ──
  if (isClient) {
    const payable = b.payment_state === 'pending' && !transferPending && ['open', 'requested'].includes(b.status);
    if (payable && payDates)
      panels.push(
        <Panel key="scheduled" title={t('Programada, sin pagar todavía', 'Scheduled, not paid yet')} tone="brand">
          <p className="text-sm">{t(`El ${fmt(payDates.payFrom)} te pediremos el pago. Los limpiadores la verán cuando esté pagada. Si no la pagas antes del ${fmt(payDates.payBy)}, la fecha se libera sin costo.`, `We'll ask for the payment on ${fmt(payDates.payFrom)}. Cleaners will see it once it's paid. If you don't pay before ${fmt(payDates.payBy)}, the date is released at no cost.`)}</p>
          <p className="mt-2 text-sm"><Link href={`/app/reservas/${b.id}/pagar`} className="underline">{t('Prefiero pagar ahora', "I'd rather pay now")}</Link>{t(': se cobra de inmediato y los limpiadores la ven hoy.', ': you are charged right away and cleaners see it today.')}</p>
        </Panel>,
      );
    else if (payable)
      panels.push(
        <Panel key="pay" title={t('Falta garantizar el pago', 'Payment not secured yet')} tone="amber">
          <p className="text-sm">{t('Los limpiadores verán tu reserva cuando el pago quede retenido en garantía.', 'Cleaners will see your booking once the payment is held in escrow.')}</p>
          <Link href={`/app/reservas/${b.id}/pagar`} className="btn-primary mt-3">{t('Pagar', 'Pay')} {formatCLP(b.total)}</Link>
        </Panel>,
      );
    if (noShow)
      panels.push(
        <Panel key="no-show" title={t('¿No llegó tu limpiador?', "Didn't your cleaner arrive?")} tone="red">
          <p className="text-sm">{t('Pasó la hora de inicio y nadie ha hecho check-in. Puedes pedir otro limpiador con prioridad o cancelar sin costo. En ambos casos tu dinero está protegido: si nadie toma el turno, te devolvemos el 100%.', 'The start time has passed and nobody has checked in. You can ask for another cleaner with priority or cancel at no cost. Either way your money is protected: if nobody takes the job, you get 100% back.')}</p>
          <div className="mt-3 flex flex-wrap items-start gap-2">
            <form action={bookingAction}><Hidden id={b.id} type="report_no_show" /><button className="btn-primary">{t('Buscar otro limpiador', 'Find another cleaner')}</button></form>
            <Confirm label={t('Cancelar sin costo', 'Cancel at no cost')} question={t('Se cancela la limpieza y te devolvemos el 100%.', 'The cleaning is cancelled and you get 100% back.')}>
              <form action={bookingAction}><Hidden id={b.id} type="cancel" /><button className="btn-danger btn-sm">{t('Sí, cancelar', 'Yes, cancel')}</button></form>
            </Confirm>
          </div>
        </Panel>,
      );
    if (unfinished)
      panels.push(
        <Panel key="unfinished" title={t('Esta limpieza ya debería estar lista', 'This cleaning should be done by now')} tone="amber">
          <p className="text-sm">{t('Tu limpiador hizo check-in, pero no ha enviado el trabajo. Escríbele por el chat. Si no terminó o no responde, abre un reclamo: el pago sigue retenido.', "Your cleaner checked in but hasn't submitted the work. Write to them in the chat. If they didn't finish or don't answer, open a claim: the payment stays on hold.")}</p>
          <ClaimForm id={b.id} total={b.total} unfinished />
        </Panel>,
      );
    if (b.status === 'submitted')
      panels.push(
        <Panel key="review" title={t('Revisa la limpieza', 'Review the cleaning')} tone="brand">
          <p className="text-sm">{t(`Mira el checklist y las fotos. Tienes ${reviewHours} h desde el envío para aprobar o reportar un problema.`, `Check the checklist and photos. You have ${reviewHours} h from submission to approve or report a problem.`)}</p>
          <form action={bookingAction} className="mt-3 space-y-3">
            <Hidden id={b.id} type="approve" />
            <label className="label">{t('Calificación', 'Rating')}
              <select name="rating" className="input" defaultValue="5">
                {[[5, t('Excelente', 'Excellent')], [4, t('Muy bien', 'Very good')], [3, t('Correcto', 'OK')], [2, t('Regular', 'Fair')], [1, t('Mal', 'Bad')]].map(([n, label]) => (
                  <option key={n} value={n}>{'★'.repeat(n as number)} · {label}</option>
                ))}
              </select>
            </label>
            <label className="label">{t('Comentario (opcional)', 'Comment (optional)')}<input name="comment" className="input" maxLength={1000} /></label>
            <label className="label">{t('Propina (100% para el limpiador)', 'Tip (100% goes to the cleaner)')}
              <select name="tip" className="input" defaultValue="0">
                {[0, 1000, 2000, 3000, 5000].map((x) => <option key={x} value={x}>{x ? formatCLP(x) : t('Sin propina', 'No tip')}</option>)}
              </select>
            </label>
            <button className="btn-primary w-full">{t('Aprobar y liberar pago', 'Approve and release payment')}</button>
          </form>
          <ClaimForm id={b.id} total={b.total} />
        </Panel>,
      );
    if (['open', 'requested', 'accepted'].includes(b.status) && !transferPending && !noShow) {
      const late = b.status === 'accepted' && hoursLeft < freeCancelHours;
      panels.push(
        <Panel key="cancel" title={t('Cancelar', 'Cancel')}>
          <p className="text-sm text-slate-600">
            {late
              ? (() => {
                  const fee = formatCLP(b.total - computeSettlement({ price: b.price, bonus: 0 }, Math.round((1 - lateCancelPct) * 100)).refund);
                  const pct = Math.round(lateCancelPct * 100);
                  return t(`Faltan menos de ${freeCancelHours} h: se cobrará el ${pct}% (${fee}) para compensar al limpiador.`, `Less than ${freeCancelHours} h to go: ${pct}% (${fee}) will be charged to compensate the cleaner.`);
                })()
              : b.payment_state === 'pending'
                ? t('No se ha cobrado nada. Puedes cancelarla sin costo.', 'Nothing has been charged. You can cancel at no cost.')
                : t('Cancelación gratuita: la retención se libera completa.', 'Free cancellation: the hold is released in full.')}
          </p>
          {b.status === 'accepted' && hoursLeft < 2 && !arrived && <p className="mt-1 text-sm text-slate-600">{t(`Si tu limpiador no llega, desde ${settings.noShowMinutes} min después de la hora podrás pedir otro o cancelar sin costo aquí mismo.`, `If your cleaner doesn't arrive, from ${settings.noShowMinutes} min after the start you can ask for another one or cancel at no cost right here.`)}</p>}
          <div className="mt-2">
            <Confirm small label={t('Cancelar reserva', 'Cancel booking')} question={late ? t('Se cobrará el monto indicado. ¿Cancelar igual?', 'The amount above will be charged. Cancel anyway?') : t('¿Cancelar esta limpieza?', 'Cancel this cleaning?')}>
              <form action={bookingAction}><Hidden id={b.id} type="cancel" /><button className="btn-danger btn-sm">{t('Sí, cancelar', 'Yes, cancel')}</button></form>
            </Confirm>
          </div>
        </Panel>,
      );
    }
  }

  // ── cleaner ──
  if (me.role === 'cleaner') {
    if (b.status === 'open' || (b.status === 'requested' && isCleaner))
      panels.push(
        <Panel key="accept" title={b.status === 'requested' ? t('Te pidieron esta limpieza', 'You were asked for this cleaning') : t('Trabajo disponible', 'Job available')} tone="brand">
          <p className="text-sm">{t('Recibirás', "You'll get")} <b>{formatCLP(b.cleaner_pay + b.bonus)}</b>{b.bonus > 0 && t(' (incluye bono de urgencia)', ' (includes urgency bonus)')}. {t('El pago del cliente ya está retenido en garantía.', "The client's payment is already held in escrow.")}</p>
          {me.verification !== 'verified' && <p className="mt-2 text-sm text-amber-700">{t('Debes completar tu verificación antes de aceptar.', 'You must complete your verification before accepting.')}</p>}
          {me.verification === 'verified' && !me.conductOk && <div className="mt-3"><ConductCard accepted={false} at={null} back={`/app/reservas/${b.id}`} /></div>}
          <div className="mt-3 flex gap-2">
            <form action={bookingAction}><Hidden id={b.id} type="accept" /><button className="btn-primary" disabled={me.verification !== 'verified' || !me.conductOk}>{t('Aceptar trabajo', 'Accept job')}</button></form>
            {b.status === 'requested' && <form action={bookingAction}><Hidden id={b.id} type="decline" /><button className="btn">{t('Rechazar', 'Decline')}</button></form>}
          </div>
        </Panel>,
      );
    if (isCleaner && b.status === 'accepted')
      panels.push(
        <Panel key="checkin" title={t('Cuando llegues', 'When you arrive')} tone="brand">
          <p className="text-sm">{t('Apenas entres, saca fotos del', 'As soon as you get in, take')} <b>{t('antes', 'before')}</b> {t('(en la sección Fotos) y luego haz check-in para empezar el checklist (disponible desde 60 min antes). Las fotos muestran cómo encontraste la propiedad y te protegen si después hay un reclamo.', 'photos (in the Photos section), then check in to start the checklist (available from 60 min before). The photos show how you found the property and protect you if there is a claim later.')}</p>
          <p className="mt-1 text-xs">{befores >= minBeforePhotos ? '✅' : '⬜'} {t('Fotos del antes', 'Before photos')}: {befores}{minBeforePhotos > 0 && ` ${t('de', 'of')} ${minBeforePhotos} ${t('mínimo', 'minimum')}`}</p>
          <ConductReminder />
          <div className="mt-3 flex flex-wrap gap-2">
            <form action={bookingAction}><Hidden id={b.id} type="check_in" /><button className="btn-primary" disabled={befores < minBeforePhotos}>{t('Hacer check-in', 'Check in')}</button></form>
            <Confirm label={t('No puedo ir', "I can't make it")} question={hoursLeft < freeCancelHours ? t('Falta poco: esto baja tu índice de cumplimiento. ¿Dejar este trabajo?', 'Short notice: this lowers your reliability score. Leave this job?') : t('¿Dejar este trabajo? Se publicará para otra persona.', 'Leave this job? It will be posted for someone else.')}>
              <form action={bookingAction}><Hidden id={b.id} type="cancel" /><button className="btn-danger btn-sm">{t('Sí, no puedo ir', "Yes, I can't make it")}</button></form>
            </Confirm>
          </div>
          {<p className="mt-2 text-xs text-slate-500">{t(`Cancelar con más de ${freeCancelHours} h de anticipación no tiene consecuencias. Con menos, el trabajo se republica con bono de urgencia y baja tu índice de cumplimiento (visible para los clientes). Si es por fuerza mayor, escribe a Soporte para justificarlo.`, `Cancelling more than ${freeCancelHours} h ahead has no consequences. With less notice, the job is reposted with an urgency bonus and your reliability score drops (clients can see it). If it's due to an emergency, write to Support to have it excused.`)}</p>}
        </Panel>,
      );
    if (isCleaner && b.status === 'in_progress') {
      const pending = d.tasks.filter((t) => !t.done).length;
      const afters = d.photos.filter((p) => p.kind === 'after').length;
      panels.push(
        <Panel key="submit" title={t('Terminar y enviar', 'Finish and submit')} tone="brand">
          <ul className="space-y-1.5 text-sm">
            <li className="flex items-center gap-2"><Tick done={pending === 0} /> {t('Checklist completo', 'Checklist complete')} {pending > 0 && t(`(faltan ${pending})`, `(${pending} left)`)}</li>
            <li className="flex items-center gap-2"><Tick done={afters > 0} /> {t('Al menos una foto del después', 'At least one "after" photo')}</li>
          </ul>
          <form action={bookingAction} className="mt-3"><Hidden id={b.id} type="submit" /><button className="btn-primary" disabled={pending > 0 || afters === 0}>{t('Enviar al cliente', 'Send to client')}</button></form>
        </Panel>,
      );
    }
    if (isCleaner && b.status === 'submitted')
      panels.push(<Panel key="wait" title={t('Esperando al cliente', 'Waiting for the client')}><p className="text-sm">{t('Si no responde, tu pago se libera automáticamente el', "If they don't respond, your payment is released automatically on")} {fmt(b.review_deadline)}.</p></Panel>);
  }

  // ── dispute negotiation (client & cleaner) ──
  if (b.status === 'disputed' && dispute && (isClient || isCleaner)) {
    const myRole = isClient ? 'client' : 'cleaner';
    const theirs = dispute.proposal.by !== myRole;
    panels.push(
      <Panel key="dispute" title={dispute.escalated ? t('En revisión de Soporte', 'Under Support review') : t('Negociación del reclamo', 'Claim negotiation')} tone="red">
        <p className="text-sm">{t('Propuesta actual:', 'Current proposal:')} <b>{dispute.proposal.refundPct}% {t('de reembolso', 'refund')}</b> ({formatCLP(Math.round(b.total * dispute.proposal.refundPct / 100))}), {t('propuesta por', 'proposed by')} {dispute.proposal.by === 'client' ? t('el cliente', 'the client') : t('el limpiador', 'the cleaner')}.</p>
        {dispute.escalated ? (
          <p className="mt-2 text-sm text-slate-600">{t('Soporte está revisando las evidencias. El pago sigue retenido. Puedes agregar comentarios abajo.', 'Support is reviewing the evidence. The payment stays on hold. You can add comments below.')}</p>
        ) : (
          <div className="mt-3 space-y-3">
            {theirs && <form action={bookingAction}><Hidden id={b.id} type="accept_proposal" /><button className="btn-primary">{t('Aceptar', 'Accept')} {dispute.proposal.refundPct}%</button></form>}
            <form action={bookingAction} className="flex flex-wrap items-end gap-2">
              <Hidden id={b.id} type="propose" />
              <label className="label">{t('Contrapropuesta', 'Counter-offer')}
                <select name="refundPct" className="input w-32">{[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((p) => <option key={p} value={p}>{p}%</option>)}</select>
              </label>
              <input name="message" className="input min-w-40 flex-1" placeholder={t('Explica tu propuesta', 'Explain your proposal')} maxLength={2000} />
              <button className="btn">{t('Proponer', 'Propose')}</button>
            </form>
            <div className="flex flex-wrap gap-2">
              <form action={bookingAction}><Hidden id={b.id} type="escalate" /><button className="btn btn-sm">{t('Pedir revisión de Soporte', 'Ask Support to review')}</button></form>
              {isClient && <form action={bookingAction}><Hidden id={b.id} type="withdraw_dispute" /><button className="btn btn-sm">{t('Retirar reclamo y liberar pago', 'Withdraw claim and release payment')}</button></form>}
            </div>
            <p className="text-xs text-slate-500">{t(`Sin acuerdo en ${DEFAULT_SETTINGS.autoEscalateHours} h, el caso pasa automáticamente a Soporte.`, `Without an agreement within ${DEFAULT_SETTINGS.autoEscalateHours} h, the case goes to Support automatically.`)}</p>
          </div>
        )}
      </Panel>,
    );
  }

  // ── staff ──
  if (isStaff && b.status === 'disputed' && dispute)
    panels.push(
      <Panel key="resolve" title={t('Resolución de Soporte', 'Support resolution')} tone="red">
        {!dispute.escalated && (
          <form action={bookingAction} className="mb-3"><Hidden id={b.id} type="escalate" /><button className="btn btn-sm">{t('Tomar el caso (escalar)', 'Take the case (escalate)')}</button></form>
        )}
        <form action={bookingAction} className="space-y-3">
          <Hidden id={b.id} type="resolve" />
          <label className="label">{t('Reembolso al cliente', 'Refund to client')}
            <select name="refundPct" className="input" defaultValue={String(dispute.proposal.refundPct)}>
              {[0, 10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 100].map((p) => {
                const s = computeSettlement({ price: b.price, bonus: b.bonus }, p);
                return <option key={p} value={p}>{p}% · {t('reembolso', 'refund')} {formatCLP(s.refund)} · {t('limpiador', 'cleaner')} {formatCLP(s.cleanerPayout)}</option>;
              })}
            </select>
          </label>
          <label className="label">{t('Explicación para ambas partes', 'Explanation for both parties')}<textarea name="note" className="input min-h-20" minLength={10} maxLength={2000} required /></label>
          <button className="btn-primary w-full">{t('Resolver y ejecutar', 'Resolve and execute')}</button>
        </form>
        <form action={bookingAction} className="mt-3 flex gap-2">
          <Hidden id={b.id} type="reassign" />
          <input name="note" className="input" placeholder={t('Motivo de reasignación (ej. no se presentó)', "Reason for reassigning (e.g. didn't show up)")} minLength={3} required />
          <button className="btn">{t('Reasignar con bono', 'Reassign with bonus')}</button>
        </form>
      </Panel>,
    );
  if (isStaff && b.status === 'accepted')
    panels.push(
      <Panel key="reassign" title={t('Soporte', 'Support')}>
        <form action={bookingAction} className="flex gap-2">
          <Hidden id={b.id} type="reassign" />
          <input name="note" className="input" placeholder={t('Motivo (ej. limpiador no responde)', "Reason (e.g. cleaner isn't responding)")} minLength={3} required />
          <button className="btn">{t('Reasignar con bono', 'Reassign with bonus')}</button>
        </form>
      </Panel>,
    );

  if (isStaff && ['open', 'requested', 'accepted'].includes(b.status) && !transferPending)
    panels.push(
      <Panel key="staff-cancel" title={t('Cancelar por el cliente', 'Cancel for the client')}>
        <p className="mb-2 text-sm text-slate-600">{t('Sin costo para el cliente, aunque falte poco. Ambas partes reciben el aviso.', 'At no cost to the client, even at short notice. Both sides are notified.')}</p>
        <Confirm small label={t('Cancelar reserva', 'Cancel booking')} question={t('¿Cancelar y devolver el 100%?', 'Cancel and refund 100%?')}>
          <form action={bookingAction}><Hidden id={b.id} type="cancel" /><button className="btn-danger btn-sm">{t('Sí, cancelar', 'Yes, cancel')}</button></form>
        </Confirm>
      </Panel>,
    );

  return panels.length ? <>{panels}</> : null;
}

function Panel({ title, tone, children }: { title: string; tone?: 'brand' | 'amber' | 'red'; children: React.ReactNode }) {
  const cls = tone === 'brand' ? 'border-brand-500/40 bg-brand-50/60' : tone === 'amber' ? 'border-amber-300 bg-amber-50' : tone === 'red' ? 'border-red-200 bg-red-50/50' : '';
  return (
    <section className={`card ${cls}`}>
      <h2 className="h2 mb-1">{title}</h2>
      {children}
    </section>
  );
}

async function ClaimForm({ id, total, unfinished }: { id: string; total: number; unfinished?: boolean }) {
  const { t } = await getI18n();
  return (
    <details className="mt-4 rounded-xl border border-red-200 p-3">
      <summary className="cursor-pointer text-sm font-semibold text-red-700">{t('Reportar un problema', 'Report a problem')}</summary>
      <form action={bookingAction} className="mt-3 space-y-3">
        <Hidden id={id} type="open_dispute" />
        <label className="label">{t('Motivo', 'Reason')}
          <select name="reason" className="input" defaultValue={unfinished ? 'late' : undefined}>{Object.entries(REASONS).map(([k, v]) => <option key={k} value={k}>{t(...v)}</option>)}</select>
        </label>
        <label className="label">{t('¿Qué pasó?', 'What happened?')}<textarea name="detail" className="input min-h-24" minLength={10} maxLength={2000} required placeholder={t('Describe qué quedó mal. Puedes subir fotos en la sección Fotos.', 'Describe what was wrong. You can upload photos in the Photos section.')} /></label>
        <label className="label">{t('Reembolso que solicitas', 'Refund you are asking for')}
          <select name="refundPct" className="input" defaultValue={unfinished ? '100' : '30'}>
            {[10, 20, 30, 50, 70, 100].map((p) => <option key={p} value={p}>{p}% ({formatCLP(Math.round(total * p / 100))})</option>)}
          </select>
        </label>
        <p className="text-xs text-slate-500">{t('El pago seguirá retenido. El limpiador puede aceptar o contraproponer; si no hay acuerdo, Soporte decide con las evidencias. Si falta un objeto, elige "Falta un objeto": el caso pasa directo a Soporte, sin negociación.', 'The payment stays on hold. The cleaner can accept or counter-offer; if there is no agreement, Support decides based on the evidence. If something is missing, choose "Something is missing": the case goes straight to Support, with no negotiation.')}</p>
        <button className="btn-danger w-full">{t('Enviar reclamo', 'Submit claim')}</button>
      </form>
    </details>
  );
}

type IncidentRow = Awaited<ReturnType<typeof bookingIncidents>>[number];

/** "Something happened": the cleaner reports an accident, the host a missing item or a safety problem. */
async function IncidentPanel({ b, isClient, isCleaner, incidents }: { b: Detail['b']; isClient: boolean; isCleaner: boolean; incidents: IncidentRow[] }) {
  const { t, lang, locale } = await getI18n();
  const kindLabel = (k: string) => (lang === 'en' ? INCIDENT_KINDS_EN : INCIDENT_KINDS)[k as keyof typeof INCIDENT_KINDS];
  const daysSince = (Date.now() - new Date(b.starts_at).getTime()) / 864e5;
  const cleanerCan = isCleaner && ['accepted', 'in_progress', 'submitted', 'disputed'].includes(b.status);
  const clientCan = isClient && ['in_progress', 'submitted', 'disputed', 'completed'].includes(b.status) && daysSince <= CLIENT_REPORT_DAYS;
  const kinds = (isCleaner ? KINDS_BY_ROLE.cleaner : KINDS_BY_ROLE.client).filter((k) => !(isClient && b.status === 'submitted' && (k === 'missing_item' || k === 'property_damage')));
  if (!incidents.length && !cleanerCan && !clientCan && !isClient) return null;
  return (
    <section className="card">
      <h2 className="h2">{isCleaner ? t('¿Pasó algo durante el trabajo?', 'Did something happen during the job?') : t('Seguridad y reportes', 'Safety and reports')}</h2>
      {incidents.length > 0 && (
        <ul className="mt-2 space-y-2 text-sm">
          {incidents.map((i) => (
            <li key={i.id} className="rounded-xl border border-slate-200 p-2">
              <Badge className={i.status === 'open' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}>{i.status === 'open' ? t('En revisión', 'Under review') : t('Cerrado', 'Closed')}</Badge>{' '}
              <b>{kindLabel(i.kind)}</b> · {i.reporter_role === 'client' ? t('cliente', 'client') : t('limpiador', 'cleaner')} · {formatChile(i.created_at, undefined, locale)}
              <p className="mt-1 text-slate-600">{i.detail}</p>
              {i.resolution && <p className="mt-1 text-xs text-green-800">{t('Soporte', 'Support')}{i.outcome && ` · ${(lang === 'en' ? OUTCOMES[i.outcome as Outcome]?.[1] : OUTCOMES[i.outcome as Outcome]?.[0]) ?? ''}`}{i.compensation_clp ? ` · ${t('compensación', 'compensation')} ${formatCLP(i.compensation_clp)}` : ''}: {i.resolution}</p>}
            </li>
          ))}
        </ul>
      )}
      {isClient && !damageCovered(b.mode) && <p className="mt-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{ownCleanerNotice(lang)}</p>}
      {isClient && !incidents.length && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-500">
          {conductTexts(lang).hostTips.map((tip) => <li key={tip}>{tip}</li>)}
        </ul>
      )}
      {(cleanerCan || clientCan) && (
        <details className="mt-3 rounded-xl border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-semibold">{isCleaner ? t('Reportar un daño accidental o un problema', 'Report accidental damage or a problem') : t('Reportar que falta algo o un problema de seguridad', 'Report a missing item or a safety problem')}</summary>
          {isCleaner && <p className="mt-2 text-xs text-slate-500">{t('Si rompiste o dañaste algo sin querer, avísalo ahora con una foto (súbela en Fotos como "Antes" o "Después"). Reportarlo a tiempo no baja tu índice de cumplimiento.', 'If you broke or damaged something by accident, report it now with a photo (upload it under Photos as "Before" or "After"). Reporting it on time does not lower your reliability score.')} {damageCovered(b.mode) && <b>{cleanerPromise(lang)}</b>}</p>}
          {isClient && b.status === 'submitted' && <p className="mt-2 text-xs text-slate-500">{t('Si falta un objeto, usa "Reportar un problema" más arriba con el motivo "Falta un objeto": así el pago sigue retenido.', 'If an item is missing, use "Report a problem" above with the reason "Missing item" so the payment stays on hold.')} {t('Lo mismo si algo se dañó: usa el motivo de daños.', 'The same if something was damaged: use the damage reason.')}</p>}
          <form action={reportIncidentAction} className="mt-3 space-y-3">
            <input type="hidden" name="bookingId" value={b.id} />
            <label className="label">{t('Tipo', 'Type')}
              <select name="kind" className="input">{kinds.map((k) => <option key={k} value={k}>{kindLabel(k)}</option>)}</select>
            </label>
            <label className="label">{t('¿Qué pasó?', 'What happened?')}<textarea name="detail" className="input min-h-20" minLength={10} maxLength={2000} required placeholder={isCleaner ? t('Ej.: se me cayó un vaso en la cocina y se quebró.', 'E.g.: I dropped a glass in the kitchen and it broke.') : t('Ej.: no encuentro el reloj que estaba en el velador del dormitorio principal.', 'E.g.: I cannot find the watch that was on the nightstand in the main bedroom.')} /></label>
            <button className="btn-danger w-full">{t('Enviar a Soporte', 'Send to Support')}</button>
          </form>
          {isClient && <p className="mt-2 text-xs text-slate-500">{t('Soporte revisa con prioridad el registro del turno (hora de llegada, fotos y checklist). Si crees que hubo un robo, también puedes denunciarlo en Carabineros (133) o la PDI (134).', 'Support reviews the shift record first (arrival time, photos and checklist). If you think there was a theft, you can also report it to Carabineros (133) or the PDI (134).')}</p>}
        </details>
      )}
    </section>
  );
}
