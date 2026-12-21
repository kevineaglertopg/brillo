import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, Flash, PAYMENT, Reliability, StatusBadge, Stars, flashFrom } from '@/components/ui';
import { DEFAULT_SETTINGS, computeSettlement, formatCLP, type BookingStatus } from '@/core';
import { requireMe, type Me } from '@/lib/auth';
import { bookingDetail, pendingTransfer } from '@/lib/queries';
import { cleaningLabel } from '@/core/types';
import { transferDetails } from '@/lib/payments/transfer';
import { loadSettings } from '@/lib/services/bookings';
import { formatChile } from '@/lib/services/time';
import { photoUrls } from '@/lib/storage';
import { getSql } from '@/lib/db/postgres';
import { asService } from '@/lib/db/sql';
import { bookingAction, disputeMessageAction, messageAction, toggleTaskAction } from '../actions';
import { PhotoUpload } from './photo-upload';
import { ConductReminder } from '@/components/conduct';
import { ConductCard } from '@/components/conduct-card';
import { HOST_SAFETY_TIPS } from '@/core/conduct';
import { CLIENT_REPORT_DAYS, INCIDENT_KINDS, KINDS_BY_ROLE } from '@/lib/services/safety';
import { bookingIncidents } from '@/lib/queries';
import { reportIncidentAction } from '../actions';

export const metadata = { title: 'Reserva' };

const REASONS = { incomplete: 'Limpieza incompleta', quality: 'Calidad deficiente', damage: 'Daños a la propiedad', missing_item: 'Falta un objeto (posible robo)', no_show: 'No se presentó', late: 'Llegó tarde / no terminó a tiempo', other: 'Otro' } as const;
const STEPS: [string, BookingStatus[]][] = [
  ['Pagada', ['open', 'requested', 'accepted', 'in_progress', 'submitted', 'disputed', 'completed']],
  ['Confirmada', ['accepted', 'in_progress', 'submitted', 'disputed', 'completed']],
  ['En curso', ['in_progress', 'submitted', 'disputed', 'completed']],
  ['Revisión', ['submitted', 'disputed', 'completed']],
  ['Pago liberado', ['completed']],
];

type Detail = NonNullable<Awaited<ReturnType<typeof bookingDetail>>>;

export default async function BookingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const me = await requireMe();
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
  const transfer = isClientOf(b, me.id) && unpaid ? await pendingTransfer(b.id) : null;
  const incidents = isClient || isCleaner || isStaff ? await bookingIncidents(me.id, b.id) : [];
  const done = d.tasks.filter((t) => t.done).length;
  const progress = d.tasks.length ? Math.round((100 * done) / d.tasks.length) : 0;

  return (
    <div className="space-y-5">
      <div>
        <Link href="/app/reservas" className="text-sm text-slate-500 hover:underline">← Reservas</Link>
        <div className="mt-2 flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="h1">{b.property_name}</h1>
            <p className="muted text-sm">
              {b.code} · {formatChile(b.starts_at, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
              {b.deadline_at && ` · terminar antes de las ${formatChile(b.deadline_at, { hour: '2-digit', minute: '2-digit' })}`}
            </p>
          </div>
          <StatusBadge status={b.status} paymentPending={unpaid} />
        </div>
      </div>
      <Flash {...flash} />

      {!['cancelled', 'refunded'].includes(b.status) && (
        <ol className="grid grid-cols-5 gap-1 text-center text-[10px] font-semibold text-slate-400 sm:text-xs">
          {STEPS.map(([label, states]) => {
            const on = !unpaid && states.includes(b.status);
            return (
              <li key={label} className={on ? 'text-ink' : ''}>
                <div className={`mb-1 h-1.5 rounded-full ${on ? 'bg-gradient-to-r from-brand-500 to-indigo-500' : 'bg-slate-200'}`} />
                {label}
              </li>
            );
          })}
        </ol>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          {transfer && <TransferPanel id={b.id} code={b.code} amount={transfer.amount} />}
          <ActionPanel transferPending={!!transfer} d={d} me={me} isClient={isClient} isCleaner={isCleaner} isStaff={isStaff} reviewHours={settings.reviewHours} freeCancelHours={settings.freeCancelHours} lateCancelPct={settings.lateCancelPct} minBeforePhotos={settings.minBeforePhotos} />
          <IncidentPanel b={b} isClient={isClient} isCleaner={isCleaner} incidents={incidents} />

          {d.access && (isCleaner || isClient || isStaff) && (
            <section className="card border-indigo-200 bg-indigo-50/50">
              <h2 className="font-semibold">🔑 Acceso a la propiedad</h2>
              <p className="mt-1 text-sm"><b>{d.access.address}</b></p>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{d.access.instructions}</p>
              {isCleaner && <p className="mt-2 text-xs text-slate-500">Visible solo para ti mientras la reserva esté activa. No compartas la dirección ni los códigos con nadie y no hagas copias de llaves: cada acceso queda registrado.</p>}
            </section>
          )}

          {(b.notes || b.property_notes) && (
            <section className="card">
              <h2 className="font-semibold">Instrucciones</h2>
              {b.property_notes && <p className="mt-1 text-sm text-slate-700">{b.property_notes}</p>}
              {b.notes && <p className="mt-1 text-sm text-slate-700">{b.notes}</p>}
            </section>
          )}

          <section id="checklist" className="card">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold">Checklist</h2>
              <span className="text-sm text-slate-500">{done}/{d.tasks.length} · {progress}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-gradient-to-r from-brand-500 to-indigo-500" style={{ width: `${progress}%` }} /></div>
            <div className="mt-3 space-y-2">
              {Object.entries(Object.groupBy(d.tasks, (t) => t.zone)).map(([zone, tasks]) => (
                <details key={zone} open={isCleaner && b.status === 'in_progress'} className="rounded-xl border border-slate-200">
                  <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm font-semibold">
                    <span className="flex-1">{zone}</span>
                    <span className="text-xs text-slate-500">{tasks!.filter((t) => t.done).length}/{tasks!.length}</span>
                  </summary>
                  <ul className="px-3 pb-2">
                    {tasks!.map((t) => (
                      <li key={t.id} className="flex items-center gap-2 border-t border-slate-100 py-1.5 text-sm">
                        {isCleaner && b.status === 'in_progress' ? (
                          <form action={toggleTaskAction} className="contents">
                            <input type="hidden" name="bookingId" value={b.id} />
                            <input type="hidden" name="taskId" value={t.id} />
                            <input type="hidden" name="done" value={t.done ? '0' : '1'} />
                            <button aria-pressed={t.done} className={`grid size-6 shrink-0 place-items-center rounded-md border ${t.done ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300'}`} aria-label={`${t.done ? 'Desmarcar' : 'Marcar'}: ${t.label}`}>{t.done ? '✓' : ''}</button>
                          </form>
                        ) : (
                          <span className={`grid size-5 shrink-0 place-items-center rounded text-xs ${t.done ? 'bg-brand-600 text-white' : 'border border-slate-300'}`}>{t.done ? '✓' : ''}</span>
                        )}
                        <span className={t.done ? 'text-slate-400 line-through' : ''}>{t.label}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="flex-1 font-semibold">Fotos</h2>
              {isCleaner && ['accepted', 'in_progress'].includes(b.status) && (
                <>
                  <PhotoUpload bookingId={b.id} kind="before" label="Antes" />
                  <PhotoUpload bookingId={b.id} kind="after" label="Después" />
                </>
              )}
              {isClient && ['submitted', 'disputed'].includes(b.status) && <PhotoUpload bookingId={b.id} kind="issue" label="Foto del problema" />}
            </div>
            {d.photos.length ? (
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {d.photos.map((p) => (
                  <figure key={p.id} className="overflow-hidden rounded-xl border border-slate-200">
                    {urls[p.storage_path] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <a href={urls[p.storage_path]} target="_blank" rel="noreferrer"><img src={urls[p.storage_path]} alt={`Foto ${p.kind}`} className="aspect-[3/2] w-full object-cover" /></a>
                    ) : <div className="aspect-[3/2] bg-slate-100" />}
                    <figcaption className="px-2 py-1 text-[11px] text-slate-500">{{ before: 'Antes', after: 'Después', issue: 'Reclamo' }[p.kind]} · {formatChile(p.created_at, { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}</figcaption>
                  </figure>
                ))}
              </div>
            ) : (
              <p className="muted mt-2 text-sm">Aún no hay fotos.</p>
            )}
          </section>

          {d.thread.length > 0 && (
            <section id="caso" className="card">
              <h2 className="font-semibold">Caso: {REASONS[b.dispute?.reason as keyof typeof REASONS] ?? 'Reclamo'}</h2>
              <ol className="mt-3 space-y-3 border-l-2 border-slate-200 pl-4">
                {d.thread.map((m, i) => (
                  <li key={i} className="text-sm">
                    <div className="text-xs text-slate-500">
                      <b className="text-ink">{{ client: 'Cliente', cleaner: 'Limpiador', support: 'Soporte', system: 'Sistema' }[m.author_role]}</b> · {formatChile(m.created_at)}
                      {m.refund_pct != null && <Badge className="ml-2 bg-amber-100 text-amber-800">{m.kind === 'resolution' ? 'Cierre' : 'Propone'} {m.refund_pct}% reembolso</Badge>}
                    </div>
                    {m.body && <p className="mt-0.5 whitespace-pre-line">{m.body}</p>}
                  </li>
                ))}
              </ol>
              {b.status === 'disputed' && (
                <form action={disputeMessageAction} className="mt-3 flex gap-2">
                  <input type="hidden" name="bookingId" value={b.id} />
                  <input name="body" className="input" placeholder="Agregar comentario o evidencia al caso…" required minLength={2} maxLength={2000} />
                  <button className="btn">Enviar</button>
                </form>
              )}
            </section>
          )}

          {(isClient || isCleaner || isStaff) && b.cleaner_id && (
            <section id="chat" className="card">
              <h2 className="font-semibold">Mensajes</h2>
              <div className="mt-2 flex max-h-72 flex-col gap-2 overflow-y-auto rounded-xl bg-slate-50 p-2">
                {d.messages.length ? d.messages.map((m) => (
                  <div key={m.id} className={`max-w-[85%] rounded-xl border px-3 py-1.5 text-sm ${m.author_id === me.id ? 'self-end border-teal-200 bg-teal-50' : 'border-slate-200 bg-white'}`}>
                    <div className="text-[10px] text-slate-500">{m.author} · {formatChile(m.created_at, { hour: '2-digit', minute: '2-digit' })}</div>
                    {m.body}
                  </div>
                )) : <p className="muted p-2 text-sm">Sin mensajes.</p>}
              </div>
              {!isStaff && settings.maskContactsInChat && <p className="mt-2 text-[11px] text-slate-500">Por seguridad, los teléfonos, correos y enlaces de WhatsApp se ocultan. Coordina todo por aquí: así el pago y la garantía te protegen. Si es urgente, escribe a Soporte.</p>}
              {b.status !== 'cancelled' && (
                <form action={messageAction} className="mt-2 flex gap-2">
                  <input type="hidden" name="bookingId" value={b.id} />
                  <input name="body" className="input" placeholder="Escribe un mensaje…" required maxLength={2000} />
                  <button className="btn">Enviar</button>
                </form>
              )}
            </section>
          )}
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24">
          <section className="card space-y-2 text-sm">
            <h2 className="font-semibold">Detalle</h2>
            <Row k="Tipo" v={`${cleaningLabel(b.cleaning_type, b.usage)}${b.usage === 'home' ? ' · Hogar' : b.usage === 'office' ? ' · Oficina' : ' · Arriendo corto'}`} />
            <Row k="Propiedad" v={`${b.kind} · ${b.beds}D/${b.baths}B · ${b.sqm} m² · ${b.comuna}`} />
            <Row k="Duración estimada" v={`${String(b.price.durationHours).replace('.', ',')} h`} />
            <Row k="Cliente" v={b.client_name} />
            <Row k="Limpiador" v={b.cleaner_name ? <span>{b.cleaner_name} {b.cleaner_rating > 0 && <Stars value={Number(b.cleaner_rating)} />} <Reliability pct={b.cleaner_reliability} /></span> : b.mode === 'market' ? 'Buscando…' : '—'} />
            {b.extras?.length > 0 && <Row k="Extras" v={b.extras.length} />}
          </section>

          <section className="card space-y-2 text-sm">
            <h2 className="font-semibold">Pago</h2>
            <Badge className="bg-indigo-100 text-indigo-800">{PAYMENT[b.payment_state]}</Badge>
            {(isClient || isStaff) && (
              <>
                <Row k="Servicio" v={formatCLP(b.price.service)} />
                <Row k={`Tarifa Naki (${Math.round(b.price.feePct * 100)}%)`} v={formatCLP(b.price.fee)} />
                <Row k={<b>Total</b>} v={<b>{formatCLP(b.total)}</b>} />
              </>
            )}
            {(isCleaner || isStaff || (me.role === 'cleaner' && b.status === 'open')) && (
              <>
                <Row k={isCleaner || me.role === 'cleaner' ? 'Tu pago' : 'Pago al limpiador (sin reclamos)'} v={<b>{formatCLP(b.cleaner_pay + b.bonus)}</b>} />
                {b.bonus > 0 && <Row k="Incluye bono" v={formatCLP(b.bonus)} />}
                {b.price.commissionReason && <Row k="Comisión reducida" v={`${Math.round(b.price.commissionPct * 100)}% · ${b.price.commissionReason}`} />}
              </>
            )}
            {b.tip > 0 && <Row k="Propina" v={formatCLP(b.tip)} />}
            {b.status === 'submitted' && b.review_deadline && (
              <p className="rounded-xl bg-amber-50 p-2 text-xs text-amber-800">Se libera automáticamente el {formatChile(b.review_deadline)} si no hay reclamo.</p>
            )}
            {d.ledger.length > 0 && (
              <details className="pt-1">
                <summary className="cursor-pointer text-xs font-semibold text-slate-600">Ver movimientos</summary>
                <ul className="mt-2 space-y-1 text-xs">
                  {d.ledger.map((l, i) => (
                    <li key={i} className="flex justify-between gap-2"><span className="text-slate-600">{l.description}</span><span className="tabular-nums">{formatCLP(l.amount)}</span></li>
                  ))}
                </ul>
              </details>
            )}
          </section>

          {d.review && (
            <section className="card text-sm">
              <h2 className="font-semibold">Reseña</h2>
              <Stars value={d.review.rating} />
              {d.review.comment && <p className="mt-1 text-slate-700">“{d.review.comment}”</p>}
            </section>
          )}

          <section className="card">
            <h2 className="font-semibold">Historial</h2>
            <ol className="mt-2 space-y-2 border-l-2 border-slate-200 pl-3 text-xs">
              {d.events.map((e, i) => (
                <li key={i}><span className="text-slate-500">{formatChile(e.created_at)}</span><br />{e.text}</li>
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

function TransferPanel({ id, code, amount }: { id: string; code: string; amount: number }) {
  const t = transferDetails();
  const rows: [string, string][] = [
    ['Banco', t.bank], ['Tipo de cuenta', t.accountType], ['Número', t.accountNumber], ['Titular', t.holder], ['RUT', t.rut], ['Correo', t.email],
    ['Monto exacto', formatCLP(amount)], ['Comentario / asunto', code],
  ];
  return (
    <section className="card border-amber-300 bg-amber-50">
      <h2 className="font-semibold">Transfiere para confirmar tu reserva</h2>
      <p className="mt-1 text-sm text-slate-700">Usa el código <b>{code}</b> en el comentario de la transferencia. Publicamos la reserva apenas confirmemos el pago.</p>
      {t.demo && <p className="mt-2 text-xs font-semibold text-amber-800">Datos de ejemplo (demostración): no transfieras dinero real.</p>}
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents"><dt className="text-slate-500">{k}</dt><dd className="font-semibold">{v}</dd></div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-slate-600">¿Prefieres tarjeta? <Link href={`/app/reservas/${id}/pagar`} className="underline">Paga con tarjeta</Link> y anulamos la transferencia pendiente.</p>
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

function ActionPanel({ transferPending, d, me, isClient, isCleaner, isStaff, reviewHours, freeCancelHours, lateCancelPct, minBeforePhotos }: {
  transferPending: boolean; d: Detail; me: Me; isClient: boolean; isCleaner: boolean; isStaff: boolean; reviewHours: number; freeCancelHours: number; lateCancelPct: number; minBeforePhotos: number;
}) {
  const { b } = d;
  const hoursLeft = (new Date(b.starts_at).getTime() - Date.now()) / 3_600_000;
  const dispute = b.dispute as null | { proposal: { by: string; refundPct: number }; escalated: boolean; detail: string };
  const panels: React.ReactNode[] = [];
  const befores = d.photos.filter((p) => p.kind === 'before').length;

  // ── client ──
  if (isClient) {
    if (b.payment_state === 'pending' && !transferPending && ['open', 'requested'].includes(b.status))
      panels.push(
        <Panel key="pay" title="Falta garantizar el pago" tone="amber">
          <p className="text-sm">Los limpiadores verán tu reserva cuando el pago quede retenido en garantía.</p>
          <Link href={`/app/reservas/${b.id}/pagar`} className="btn-primary mt-3">Pagar {formatCLP(b.total)}</Link>
        </Panel>,
      );
    if (b.status === 'submitted')
      panels.push(
        <Panel key="review" title="Revisa la limpieza" tone="brand">
          <p className="text-sm">Mira el checklist y las fotos. Tienes {reviewHours} h desde el envío para aprobar o reportar un problema.</p>
          <form action={bookingAction} className="mt-3 space-y-3">
            <Hidden id={b.id} type="approve" />
            <label className="label">Calificación
              <select name="rating" className="input" defaultValue="5">
                {[[5, 'Excelente'], [4, 'Muy bien'], [3, 'Correcto'], [2, 'Regular'], [1, 'Mal']].map(([n, t]) => (
                  <option key={n} value={n}>{'★'.repeat(n as number)} · {t}</option>
                ))}
              </select>
            </label>
            <label className="label">Comentario (opcional)<input name="comment" className="input" maxLength={1000} /></label>
            <label className="label">Propina (100% para el limpiador)
              <select name="tip" className="input" defaultValue="0">
                {[0, 1000, 2000, 3000, 5000].map((t) => <option key={t} value={t}>{t ? formatCLP(t) : 'Sin propina'}</option>)}
              </select>
            </label>
            <button className="btn-primary w-full">Aprobar y liberar pago</button>
          </form>
          <details className="mt-4 rounded-xl border border-red-200 p-3">
            <summary className="cursor-pointer text-sm font-semibold text-red-700">Reportar un problema</summary>
            <form action={bookingAction} className="mt-3 space-y-3">
              <Hidden id={b.id} type="open_dispute" />
              <label className="label">Motivo
                <select name="reason" className="input">{Object.entries(REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              </label>
              <label className="label">¿Qué pasó?<textarea name="detail" className="input min-h-24" minLength={10} maxLength={2000} required placeholder="Describe qué quedó mal. Puedes subir fotos en la sección Fotos." /></label>
              <label className="label">Reembolso que solicitas
                <select name="refundPct" className="input" defaultValue="30">
                  {[10, 20, 30, 50, 70, 100].map((p) => <option key={p} value={p}>{p}% ({formatCLP(Math.round(b.total * p / 100))})</option>)}
                </select>
              </label>
              <p className="text-xs text-slate-500">El pago seguirá retenido. El limpiador puede aceptar o contraproponer; si no hay acuerdo, Soporte decide con las evidencias. Si falta un objeto, elige "Falta un objeto": el caso pasa directo a Soporte, sin negociación.</p>
              <button className="btn-danger w-full">Enviar reclamo</button>
            </form>
          </details>
        </Panel>,
      );
    if (['open', 'requested', 'accepted'].includes(b.status) && b.payment_state !== 'pending') {
      const late = b.status === 'accepted' && hoursLeft < freeCancelHours;
      panels.push(
        <Panel key="cancel" title="Cancelar">
          <p className="text-sm text-slate-600">
            {late ? `Faltan menos de ${freeCancelHours} h: se cobrará el ${Math.round(lateCancelPct * 100)}% (${formatCLP(b.total - computeSettlement({ price: b.price, bonus: 0 }, Math.round((1 - lateCancelPct) * 100)).refund)}) para compensar al limpiador.` : 'Cancelación gratuita: la retención se libera completa.'}
          </p>
          <form action={bookingAction} className="mt-2"><Hidden id={b.id} type="cancel" /><button className="btn-danger btn-sm">Cancelar reserva</button></form>
        </Panel>,
      );
    }
  }

  // ── cleaner ──
  if (me.role === 'cleaner') {
    if (b.status === 'open' || (b.status === 'requested' && isCleaner))
      panels.push(
        <Panel key="accept" title={b.status === 'requested' ? 'Te pidieron esta limpieza' : 'Trabajo disponible'} tone="brand">
          <p className="text-sm">Recibirás <b>{formatCLP(b.cleaner_pay + b.bonus)}</b>{b.bonus > 0 && ' (incluye bono de urgencia)'}. El pago del cliente ya está retenido en garantía.</p>
          {me.verification !== 'verified' && <p className="mt-2 text-sm text-amber-700">Debes completar tu verificación antes de aceptar.</p>}
          {me.verification === 'verified' && !me.conductOk && <div className="mt-3"><ConductCard accepted={false} at={null} back={`/app/reservas/${b.id}`} /></div>}
          <div className="mt-3 flex gap-2">
            <form action={bookingAction}><Hidden id={b.id} type="accept" /><button className="btn-primary" disabled={me.verification !== 'verified' || !me.conductOk}>Aceptar trabajo</button></form>
            {b.status === 'requested' && <form action={bookingAction}><Hidden id={b.id} type="decline" /><button className="btn">Rechazar</button></form>}
          </div>
        </Panel>,
      );
    if (isCleaner && b.status === 'accepted')
      panels.push(
        <Panel key="checkin" title="Cuando llegues" tone="brand">
          <p className="text-sm">Apenas entres, saca {minBeforePhotos > 1 ? `al menos ${minBeforePhotos} fotos` : 'fotos'} del <b>antes</b> (en la sección Fotos) y luego haz check-in para empezar el checklist (disponible desde 60 min antes). Las fotos muestran cómo encontraste la propiedad y te protegen si después hay un reclamo.</p>
          <p className="mt-1 text-xs">{befores >= minBeforePhotos ? '✅' : '⬜'} Fotos del antes: {befores}{minBeforePhotos > 0 && ` de ${minBeforePhotos} mínimo`}</p>
          <ConductReminder />
          <div className="mt-3 flex flex-wrap gap-2">
            <form action={bookingAction}><Hidden id={b.id} type="check_in" /><button className="btn-primary" disabled={befores < minBeforePhotos}>Hacer check-in</button></form>
            <form action={bookingAction}><Hidden id={b.id} type="cancel" /><button className="btn-danger">No puedo ir</button></form>
          </div>
          {<p className="mt-2 text-xs text-slate-500">Cancelar con más de {freeCancelHours} h de anticipación no tiene consecuencias. Con menos, el trabajo se republica con bono de urgencia y baja tu índice de cumplimiento (visible para los clientes). Si es por fuerza mayor, escribe a Soporte para justificarlo.</p>}
        </Panel>,
      );
    if (isCleaner && b.status === 'in_progress') {
      const pending = d.tasks.filter((t) => !t.done).length;
      const afters = d.photos.filter((p) => p.kind === 'after').length;
      panels.push(
        <Panel key="submit" title="Terminar y enviar" tone="brand">
          <ul className="text-sm">
            <li>{pending === 0 ? '✅' : '⬜'} Checklist completo {pending > 0 && `(faltan ${pending})`}</li>
            <li>{afters > 0 ? '✅' : '⬜'} Al menos una foto del después</li>
          </ul>
          <form action={bookingAction} className="mt-3"><Hidden id={b.id} type="submit" /><button className="btn-primary" disabled={pending > 0 || afters === 0}>Enviar al cliente</button></form>
        </Panel>,
      );
    }
    if (isCleaner && b.status === 'submitted')
      panels.push(<Panel key="wait" title="Esperando al cliente"><p className="text-sm">Si no responde, tu pago se libera automáticamente el {formatChile(b.review_deadline)}.</p></Panel>);
  }

  // ── dispute negotiation (client & cleaner) ──
  if (b.status === 'disputed' && dispute && (isClient || isCleaner)) {
    const myRole = isClient ? 'client' : 'cleaner';
    const theirs = dispute.proposal.by !== myRole;
    panels.push(
      <Panel key="dispute" title={dispute.escalated ? 'En revisión de Soporte' : 'Negociación del reclamo'} tone="red">
        <p className="text-sm">Propuesta actual: <b>{dispute.proposal.refundPct}% de reembolso</b> ({formatCLP(Math.round(b.total * dispute.proposal.refundPct / 100))}), propuesta por {dispute.proposal.by === 'client' ? 'el cliente' : 'el limpiador'}.</p>
        {dispute.escalated ? (
          <p className="mt-2 text-sm text-slate-600">Soporte está revisando las evidencias. El pago sigue retenido. Puedes agregar comentarios abajo.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {theirs && <form action={bookingAction}><Hidden id={b.id} type="accept_proposal" /><button className="btn-primary">Aceptar {dispute.proposal.refundPct}%</button></form>}
            <form action={bookingAction} className="flex flex-wrap items-end gap-2">
              <Hidden id={b.id} type="propose" />
              <label className="label">Contrapropuesta
                <select name="refundPct" className="input w-32">{[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((p) => <option key={p} value={p}>{p}%</option>)}</select>
              </label>
              <input name="message" className="input min-w-40 flex-1" placeholder="Explica tu propuesta" maxLength={2000} />
              <button className="btn">Proponer</button>
            </form>
            <div className="flex flex-wrap gap-2">
              <form action={bookingAction}><Hidden id={b.id} type="escalate" /><button className="btn btn-sm">Pedir revisión de Soporte</button></form>
              {isClient && <form action={bookingAction}><Hidden id={b.id} type="withdraw_dispute" /><button className="btn btn-sm">Retirar reclamo y liberar pago</button></form>}
            </div>
            <p className="text-xs text-slate-500">Sin acuerdo en {DEFAULT_SETTINGS.autoEscalateHours} h, el caso pasa automáticamente a Soporte.</p>
          </div>
        )}
      </Panel>,
    );
  }

  // ── staff ──
  if (isStaff && b.status === 'disputed' && dispute)
    panels.push(
      <Panel key="resolve" title="Resolución de Soporte" tone="red">
        {!dispute.escalated && (
          <form action={bookingAction} className="mb-3"><Hidden id={b.id} type="escalate" /><button className="btn btn-sm">Tomar el caso (escalar)</button></form>
        )}
        <form action={bookingAction} className="space-y-3">
          <Hidden id={b.id} type="resolve" />
          <label className="label">Reembolso al cliente
            <select name="refundPct" className="input" defaultValue={String(dispute.proposal.refundPct)}>
              {[0, 10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 100].map((p) => {
                const s = computeSettlement({ price: b.price, bonus: b.bonus }, p);
                return <option key={p} value={p}>{p}% · reembolso {formatCLP(s.refund)} · limpiador {formatCLP(s.cleanerPayout)}</option>;
              })}
            </select>
          </label>
          <label className="label">Explicación para ambas partes<textarea name="note" className="input min-h-20" minLength={10} maxLength={2000} required /></label>
          <button className="btn-primary w-full">Resolver y ejecutar</button>
        </form>
        <form action={bookingAction} className="mt-3 flex gap-2">
          <Hidden id={b.id} type="reassign" />
          <input name="note" className="input" placeholder="Motivo de reasignación (ej. no se presentó)" minLength={3} required />
          <button className="btn">Reasignar con bono</button>
        </form>
      </Panel>,
    );
  if (isStaff && b.status === 'accepted')
    panels.push(
      <Panel key="reassign" title="Soporte">
        <form action={bookingAction} className="flex gap-2">
          <Hidden id={b.id} type="reassign" />
          <input name="note" className="input" placeholder="Motivo (ej. limpiador no responde)" minLength={3} required />
          <button className="btn">Reasignar con bono</button>
        </form>
      </Panel>,
    );

  return panels.length ? <>{panels}</> : null;
}

function Panel({ title, tone, children }: { title: string; tone?: 'brand' | 'amber' | 'red'; children: React.ReactNode }) {
  const cls = tone === 'brand' ? 'border-brand-500/40 bg-brand-50/60' : tone === 'amber' ? 'border-amber-300 bg-amber-50' : tone === 'red' ? 'border-red-200 bg-red-50/50' : '';
  return (
    <section className={`card ${cls}`}>
      <h2 className="mb-1 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

type IncidentRow = Awaited<ReturnType<typeof bookingIncidents>>[number];

/** "Something happened": the cleaner reports an accident, the host a missing item or a safety problem. */
function IncidentPanel({ b, isClient, isCleaner, incidents }: { b: Detail['b']; isClient: boolean; isCleaner: boolean; incidents: IncidentRow[] }) {
  const daysSince = (Date.now() - new Date(b.starts_at).getTime()) / 864e5;
  const cleanerCan = isCleaner && ['accepted', 'in_progress', 'submitted', 'disputed'].includes(b.status);
  const clientCan = isClient && ['in_progress', 'submitted', 'disputed', 'completed'].includes(b.status) && daysSince <= CLIENT_REPORT_DAYS;
  const kinds = (isCleaner ? KINDS_BY_ROLE.cleaner : KINDS_BY_ROLE.client).filter((k) => !(k === 'missing_item' && b.status === 'submitted'));
  if (!incidents.length && !cleanerCan && !clientCan && !isClient) return null;
  return (
    <section className="card">
      <h2 className="font-semibold">{isCleaner ? '¿Pasó algo durante el trabajo?' : 'Seguridad y reportes'}</h2>
      {incidents.length > 0 && (
        <ul className="mt-2 space-y-2 text-sm">
          {incidents.map((i) => (
            <li key={i.id} className="rounded-xl border border-slate-200 p-2">
              <Badge className={i.status === 'open' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}>{i.status === 'open' ? 'En revisión' : 'Cerrado'}</Badge>{' '}
              <b>{INCIDENT_KINDS[i.kind as keyof typeof INCIDENT_KINDS]}</b> · {i.reporter_role === 'client' ? 'cliente' : 'limpiador'} · {formatChile(i.created_at)}
              <p className="mt-1 text-slate-600">{i.detail}</p>
              {i.resolution && <p className="mt-1 text-xs text-green-800">Soporte: {i.resolution}</p>}
            </li>
          ))}
        </ul>
      )}
      {isClient && !incidents.length && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-500">
          {HOST_SAFETY_TIPS.map((t) => <li key={t}>{t}</li>)}
        </ul>
      )}
      {(cleanerCan || clientCan) && (
        <details className="mt-3 rounded-xl border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-semibold">{isCleaner ? 'Reportar un daño accidental o un problema' : 'Reportar que falta algo o un problema de seguridad'}</summary>
          {isCleaner && <p className="mt-2 text-xs text-slate-500">Si rompiste o dañaste algo sin querer, avísalo ahora con una foto (súbela en Fotos como &quot;Antes&quot; o &quot;Después&quot;). Reportarlo a tiempo no baja tu índice de cumplimiento.</p>}
          {isClient && b.status === 'submitted' && <p className="mt-2 text-xs text-slate-500">Si falta un objeto, usa &quot;Reportar un problema&quot; más arriba con el motivo &quot;Falta un objeto&quot;: así el pago sigue retenido.</p>}
          <form action={reportIncidentAction} className="mt-3 space-y-3">
            <input type="hidden" name="bookingId" value={b.id} />
            <label className="label">Tipo
              <select name="kind" className="input">{kinds.map((k) => <option key={k} value={k}>{INCIDENT_KINDS[k]}</option>)}</select>
            </label>
            <label className="label">¿Qué pasó?<textarea name="detail" className="input min-h-20" minLength={10} maxLength={2000} required placeholder={isCleaner ? 'Ej.: se me cayó un vaso en la cocina y se quebró.' : 'Ej.: no encuentro el reloj que estaba en el velador del dormitorio principal.'} /></label>
            <button className="btn-danger w-full">Enviar a Soporte</button>
          </form>
          {isClient && <p className="mt-2 text-xs text-slate-500">Soporte revisa con prioridad el registro del turno (hora de llegada, fotos y checklist). Si crees que hubo un robo, también puedes denunciarlo en Carabineros (133) o la PDI (134).</p>}
        </details>
      )}
    </section>
  );
}
