import Link from 'next/link';
import { PendingButton } from '@/components/pending-button';
import { Badge, Empty, Flash, Stat, flashFrom } from '@/components/ui';
import { maskAccount } from '@/core/automation';
import { formatCLP } from '@/core/pricing';
import { devAuth, requireMe } from '@/lib/auth';
import { getI18n } from '@/lib/i18n/server';
import { emailIsReal } from '@/lib/messaging';
import { getPayoutProvider } from '@/lib/payouts';
import { deps } from '@/lib/server';
import { automationOverview } from '@/lib/services/automation';
import { payoutLines } from '@/lib/services/payouts';
import { formatChile } from '@/lib/services/time';
import { PayoutForm } from './payout-form';
import { loadSampleAction, resolveTransferAction, runNowAction, saveAccountantAction, sendReportAction } from './actions';

const HOUR = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Tu día', 'Your day') };
}

const TRANSFER: Record<string, [string, string, string]> = {
  pending: ['Enviando', 'Sending', 'bg-sky-100 text-sky-800'],
  succeeded: ['Pagado', 'Paid', 'bg-green-100 text-green-800'],
  failed: ['Rechazado', 'Rejected', 'bg-red-100 text-red-800'],
  review: ['Revisar en el banco', 'Check with the bank', 'bg-red-100 text-red-800'],
};
const OFFER: Record<string, [string, string, string]> = {
  offered: ['Esperando respuesta', 'Waiting for a reply', 'bg-amber-100 text-amber-800'],
  accepted: ['Aceptó', 'Accepted', 'bg-green-100 text-green-800'],
  declined: ['No puede', "Can't", 'bg-slate-200 text-slate-700'],
  expired: ['No respondió', 'No reply', 'bg-slate-200 text-slate-700'],
  closed: ['Ya no hace falta', 'No longer needed', 'bg-slate-200 text-slate-700'],
};
const MESSAGE: Record<string, [string, string, string]> = {
  queued: ['En cola', 'Queued', 'bg-sky-100 text-sky-800'],
  sent: ['Enviado', 'Sent', 'bg-green-100 text-green-800'],
  simulated: ['Simulado', 'Simulated', 'bg-amber-100 text-amber-800'],
  failed: ['Falló', 'Failed', 'bg-red-100 text-red-800'],
};

export default async function Automation({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireMe('admin');
  const { t, tr, locale } = await getI18n();
  const d = deps();
  const o = await automationOverview(d);
  const flash = <Flash {...await flashFrom(searchParams)} />;
  const title = <h1 className="h1">{t('Tu día', 'Your day')}</h1>;
  if (!o)
    return <div className="space-y-6">{title}{flash}<Empty title={t('Muy pronto', 'Coming soon')}>{t('Falta agregar las tablas de la automatización a la base de datos.', 'The automation tables still have to be added to the database.')}</Empty></div>;
  const lines = await payoutLines(d);
  const payable = lines.filter((l) => !l.blocked);
  const provider = getPayoutProvider(d.payments.name);
  const fmt = (x: string) => formatChile(x, undefined, locale);
  const blockedText = { account: t('Falta su cuenta bancaria', 'Bank account missing'), rut: t('Falta su RUT', 'RUT missing'), suspended: t('Cuenta suspendida', 'Account suspended') };
  const tag = (real: boolean) => (real ? <Badge className="bg-green-100 text-green-800">{t('Funciona de verdad', 'Works for real')}</Badge> : <Badge className="bg-amber-100 text-amber-800">{t('Simulado', 'Simulated')}</Badge>);
  const state = (m: Record<string, [string, string, string]>, k: string) => <Badge className={m[k][2]}>{t(m[k][0], m[k][1])}</Badge>;
  const row = 'flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5';
  const more = (n: number) => t(`Ver ${n} más`, `Show ${n} more`);
  const byBooking = Object.values(Object.groupBy(o.offers, (x) => x.booking_id)).map((l) => l!.toSorted((a, b) => a.position - b.position));
  const waiting = payable.length + o.todo.cases + o.todo.reports + o.bot.waiting + o.todo.cleaners;
  const [year, monthNo] = o.period.split('-').map(Number);
  const month = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(year, monthNo - 1, 1));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {title}
          <p className="muted mt-1 text-sm">{waiting === 0 ? t('No tienes nada pendiente. Lo demás corre solo.', 'Nothing is waiting for you. The rest runs on its own.') : waiting === 1 ? t('Hay 1 cosa que necesita tu decisión.', '1 thing needs your decision.') : t(`Hay ${waiting} cosas que necesitan tu decisión.`, `${waiting} things need your decision.`)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {devAuth() && <form action={loadSampleAction}><PendingButton className="btn btn-sm" busy={t('Cargando…', 'Loading…')}>{t('Cargar datos de ejemplo', 'Load sample data')}</PendingButton></form>}
          <form action={runNowAction}><PendingButton className="btn btn-sm" busy={t('Ejecutando…', 'Running…')}>{t('Ejecutar ahora', 'Run now')}</PendingButton></form>
        </div>
      </div>
      {flash}
      <div className="grid grid-cols-2 gap-x-5 gap-y-6 lg:grid-cols-4">
        <Stat label={t('Pagos por aprobar', 'Payouts to approve')} value={formatCLP(payable.reduce((s, l) => s + l.total, 0))} hint={payable.length === 1 ? t('1 persona', '1 person') : t(`${payable.length} personas`, `${payable.length} people`)} />
        <Stat label={t('Reclamos por decidir', 'Claims to decide')} value={o.todo.cases + o.todo.reports} hint={<Link href="/app/casos" className="link">{t('Ver casos', 'See cases')}</Link>} />
        <Stat label={t('Consultas esperando', 'Questions waiting')} value={o.bot.waiting} hint={<Link href="/app/ayuda" className="link">{t('Responder', 'Reply')}</Link>} />
        <Stat label={t('Limpiadores por revisar', 'Cleaners to review')} value={o.todo.cleaners} hint={<Link href="/app/admin" className="link">{t('Ver limpiadores', 'See cleaners')}</Link>} />
      </div>

      <section className="card">
        <div className="flex flex-wrap items-center gap-2"><h2 className="h2 flex-1">{t('Pagos a limpiadores', 'Cleaner payouts')}</h2>{tag(false)}</div>
        <p className="muted mt-1 text-sm">{t('Apruebas una vez y cada persona recibe una sola transferencia. En esta simulación no se mueve dinero.', 'You approve once and each person gets a single transfer. No money moves in this simulation.')}</p>
        {lines.length ? (
          <PayoutForm
            key={lines.map((l) => l.opIds.join()).join()}
            enabled={!!provider}
            rows={lines.map((l) => ({
              id: l.recipientId, name: l.name, total: l.total, ops: l.opIds.join(','),
              detail: `${l.account ? `${l.account.bank} ${maskAccount(l.account.number)} · ` : ''}${l.codes.join(', ')}`,
              blocked: l.blocked && blockedText[l.blocked],
              warning: l.accountChanged ? t('Cambió su cuenta hace poco. Confírmalo con esa persona antes de pagar.', 'Changed account recently. Confirm it with them before paying.') : null,
            }))}
          />
        ) : <p className="muted mt-3 text-sm">{t('No hay pagos pendientes.', 'No pending payouts.')}</p>}
        {o.transfers.length > 0 && (
          <>
            <h3 className="mt-5 text-sm font-semibold">{t('Últimas transferencias', 'Latest transfers')}</h3>
            <More items={o.transfers.map((x) => (
              <li key={x.id} className={row}>
                <span className="min-w-0 flex-1">{x.name}<br /><span className="text-xs text-slate-600">{x.account.bank} {maskAccount(x.account.number)} · {fmt(x.updated_at)}{x.last_error && ` · ${tr(x.last_error)}`}</span></span>
                <span className="flex flex-col items-end gap-1"><b className="tabular-nums">{formatCLP(x.amount)}</b>{state(TRANSFER, x.status)}</span>
                {x.status === 'review' && (
                  <form action={resolveTransferAction} className="grid w-full grid-cols-2 gap-2 sm:flex sm:justify-end">
                    <input type="hidden" name="id" value={x.id} />
                    <button className="btn btn-sm" name="arrived" value="1">{t('Sí llegó', 'It arrived')}</button>
                    <button className="btn btn-sm" name="arrived" value="0">{t('No llegó', "It didn't")}</button>
                  </form>
                )}
              </li>
            ))} show={3} label={more} />
          </>
        )}
      </section>

      <section className="card">
        <div className="flex flex-wrap items-center gap-2"><h2 className="h2 flex-1">{t('Reemplazos', 'Replacements')}</h2>{tag(true)}</div>
        <p className="muted mt-1 text-sm">{t('Si alguien cancela, el turno se ofrece de a una persona: primero a quien ya limpió para ese anfitrión, luego por cumplimiento y calificación. Si nadie contesta, se avisa a toda la comuna.', 'If someone cancels, the job is offered to one person at a time: first whoever has cleaned for that host, then by reliability and rating. If nobody answers, everyone in the area is told.')}</p>
        {o.offers.length ? (
          <More items={byBooking.map((list) => (
            <li key={list[0].booking_id} className="py-3">
              <Link href={`/app/reservas/${list[0].booking_id}`} className="link">{list[0].code}</Link>
              <ol className="mt-1.5 space-y-1.5">
                {list.map((x) => (
                  <li key={x.id} className="flex items-center gap-2">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-bold">{x.position}</span>
                    <span className="min-w-0 flex-1">{x.name}{x.status === 'offered' && <span className="text-xs text-slate-600"> · {t('hasta las', 'until')} {formatChile(x.expires_at, HOUR, locale)}</span>}</span>
                    {state(OFFER, x.status)}
                  </li>
                ))}
              </ol>
              {list.every((x) => x.status === 'declined' || x.status === 'expired') && <p className="mt-1.5 text-xs text-slate-600">{t('Nadie más disponible en la lista: se avisó a toda la comuna.', 'Nobody else on the list: everyone in the area was told.')}</p>}
            </li>
          ))} show={3} label={more} />
        ) : <p className="muted mt-3 text-sm">{t('Nadie ha cancelado todavía. Para probarlo, entra como Marta y cancela un trabajo confirmado.', 'Nobody has cancelled yet. To try it, sign in as Marta and cancel a confirmed job.')}</p>}
      </section>

      <section className="card">
        <div className="flex flex-wrap items-center gap-2"><h2 className="h2 flex-1">{t('Avisos', 'Alerts')}</h2><span className="text-xs">{t('Correo', 'Email')}</span>{tag(emailIsReal())}<span className="text-xs">WhatsApp</span>{tag(false)}</div>
        <p className="muted mt-1 text-sm">{t(`Últimos 30 días: ${o.sent.email} correos y ${o.sent.whatsapp} WhatsApp. No se avisa de lo que la persona ya leyó en la app.`, `Last 30 days: ${o.sent.email} emails and ${o.sent.whatsapp} WhatsApp messages. Nothing is sent about what the person already read in the app.`)}</p>
        <More items={o.messages.map((m) => (
          <li key={m.id}>
            <details>
              <summary className="flex cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <span className="block truncate first-letter:uppercase">{m.subject.replace(/^Naki: /, '') || m.body.replace(/^Naki: /, '')}</span>
                  <span className="block truncate text-xs text-slate-600">{m.channel === 'email' ? t('Correo', 'Email') : 'WhatsApp'} · {m.name ?? m.recipient}</span>
                </span>
                {state(MESSAGE, m.status)}
              </summary>
              <p className="mb-3 whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-xs">{m.body}</p>
            </details>
          </li>
        ))} show={4} label={more} />
      </section>

      <section className="card">
        <div className="flex flex-wrap items-center gap-2"><h2 className="h2 flex-1">{t('Boletas de Naki', "Naki's receipts")} <span className="font-medium text-slate-600">{month}</span></h2>{tag(false)}</div>
        <p className="muted mt-1 text-sm">{t('Un documento por la tarifa del anfitrión y otro por la comisión del limpiador, al cerrar cada limpieza. Los simulados no existen en el SII y no tienen validez.', "One document for the host's fee and one for the cleaner's commission, when each cleaning is closed. Simulated ones don't exist at the SII (Chile's tax agency) and aren't valid.")}</p>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          {([[t('Documentos', 'Documents'), o.month.documents], [t('Neto', 'Net'), formatCLP(o.month.net)], ['IVA', formatCLP(o.month.iva)], ['Total', formatCLP(o.month.total)]] as const).map(([k, v]) => (
            <div key={k}><dt className="text-xs text-slate-600">{k}</dt><dd className="text-lg font-bold tabular-nums">{v}</dd></div>
          ))}
        </dl>
        <More items={o.documents.map((x) => (
          <li key={x.folio} className="flex items-center gap-3 py-2.5">
            <span className="min-w-0 flex-1">{x.concept === 'client_fee' ? t('Tarifa', 'Fee') : t('Comisión', 'Commission')} · {x.code}<span className="block truncate text-xs text-slate-600">{x.folio} · {x.recipient}</span></span>
            <b className="tabular-nums">{formatCLP(x.total)}</b>
          </li>
        ))} show={4} label={more} />
        <form action={saveAccountantAction} className="mt-4 flex items-end gap-2">
          <label className="label min-w-0 flex-1 sm:max-w-xs">{t('Correo del contador', "Accountant's email")}<input name="email" type="email" className="input" maxLength={200} defaultValue={o.accountant ?? ''} placeholder="contador@ejemplo.cl" /></label>
          <PendingButton className="btn">{t('Guardar', 'Save')}</PendingButton>
        </form>
        <div className="mt-3 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:flex">
          <form action={sendReportAction}><PendingButton className="btn w-full" busy={t('Enviando…', 'Sending…')} disabled={!o.accountant}>{t('Enviar resumen ahora', 'Send summary now')}</PendingButton></form>
          <a href="/api/admin/boletas.csv" className="btn">{t('Descargar detalle', 'Download details')}</a>
        </div>
        <p className="muted mt-2 text-xs">{t('Con un correo guardado, el resumen del mes anterior sale solo al empezar cada mes.', "Once an email is saved, last month's summary goes out on its own at the start of each month.")}</p>
      </section>

      <section className="card">
        <div className="flex flex-wrap items-center gap-2"><h2 className="h2 flex-1">{t('Soporte', 'Support')}</h2>{tag(true)}</div>
        <p className="mt-1 text-sm">{t(`Últimos 30 días: ${o.bot.total} conversaciones, ${o.bot.solved} resueltas sin ti y ${o.bot.waiting} esperando.`, `Last 30 days: ${o.bot.total} conversations, ${o.bot.solved} solved without you and ${o.bot.waiting} waiting.`)}</p>
        <p className="muted mt-1 text-sm">{t('Contesta lo típico con las reglas vigentes de la app. Daños, robos, seguridad, quejas y todo lo que no reconoce te llegan a ti.', "It answers common questions from the app's current rules. Damage, theft, safety, complaints and anything it doesn't recognise come to you.")}</p>
        <Link href="/app/ayuda" className="btn mt-3">{t('Ver consultas', 'See questions')}</Link>
      </section>
    </div>
  );
}

/** The first few rows; the rest opens on demand, so the page stays short on a phone. */
function More({ items, show, label }: { items: React.ReactNode[]; show: number; label: (n: number) => string }) {
  const list = 'divide-y divide-slate-100 text-sm';
  return (
    <div className="mt-2">
      <ul className={list}>{items.slice(0, show)}</ul>
      {items.length > show && (
        <details className="faq border-t border-slate-100">
          <summary className="cursor-pointer py-3 text-sm font-semibold text-brand-600">{label(items.length - show)}</summary>
          <ul className={list}>{items.slice(show)}</ul>
        </details>
      )}
    </div>
  );
}
