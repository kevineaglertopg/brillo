import Link from 'next/link';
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
import { approvePayoutsAction, loadSampleAction, resolveTransferAction, runNowAction, saveAccountantAction, sendReportAction } from './actions';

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
  const row = 'flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {title}
        <div className="flex flex-wrap gap-2">
          {devAuth() && <form action={loadSampleAction}><button className="btn btn-sm">{t('Cargar datos de ejemplo', 'Load sample data')}</button></form>}
          <form action={runNowAction}><button className="btn btn-sm">{t('Ejecutar ahora', 'Run now')}</button></form>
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
          <form action={approvePayoutsAction} className="mt-3">
            <ul className="divide-y divide-slate-100">
              {lines.map((l) => (
                <li key={l.recipientId}>
                  <label className={row}>
                    <input type="checkbox" name="ops" value={l.opIds.join(',')} disabled={!!l.blocked || !provider} defaultChecked={!l.blocked && !l.accountChanged} />
                    <span className="min-w-44 flex-1 text-sm">
                      <b>{l.name}</b><br />
                      <span className="text-xs text-slate-600">{l.account ? `${l.account.bank} ${maskAccount(l.account.number)} · ` : ''}{l.codes.join(', ')}</span>
                    </span>
                    {l.blocked && <Badge className="bg-red-100 text-red-800">{blockedText[l.blocked]}</Badge>}
                    {!l.blocked && l.accountChanged && <Badge className="bg-amber-100 text-amber-800">{t('Cambió su cuenta hace poco: confírmalo', 'Changed account recently: confirm it')}</Badge>}
                    <b className="tabular-nums">{formatCLP(l.total)}</b>
                  </label>
                </li>
              ))}
            </ul>
            <button className="btn-primary mt-3" disabled={!payable.length || !provider}>{t('Aprobar y pagar los marcados', 'Approve and pay the ticked ones')}</button>
          </form>
        ) : <p className="muted mt-3 text-sm">{t('No hay pagos pendientes.', 'No pending payouts.')}</p>}
        {o.transfers.length > 0 && (
          <>
            <h3 className="mt-5 text-sm font-semibold">{t('Últimas transferencias', 'Latest transfers')}</h3>
            <ul className="divide-y divide-slate-100 text-sm">
              {o.transfers.map((x) => (
                <li key={x.id} className={row}>
                  <span className="min-w-44 flex-1">{x.name}<br /><span className="text-xs text-slate-600">{x.account.bank} {maskAccount(x.account.number)} · {fmt(x.updated_at)}{x.provider_ref && ` · ${x.provider_ref}`}{x.last_error && ` · ${tr(x.last_error)}`}</span></span>
                  {state(TRANSFER, x.status)}
                  <b className="tabular-nums">{formatCLP(x.amount)}</b>
                  {x.status === 'review' && (
                    <form action={resolveTransferAction} className="flex gap-2">
                      <input type="hidden" name="id" value={x.id} />
                      <button className="btn btn-sm" name="arrived" value="1">{t('Sí llegó', 'It arrived')}</button>
                      <button className="btn btn-sm" name="arrived" value="0">{t('No llegó', "It didn't")}</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="card">
        <div className="flex flex-wrap items-center gap-2"><h2 className="h2 flex-1">{t('Reemplazos', 'Replacements')}</h2>{tag(true)}</div>
        <p className="muted mt-1 text-sm">{t('Si alguien cancela, el turno se ofrece de a una persona: primero a quien ya limpió para ese anfitrión, luego por cumplimiento y calificación. Si nadie contesta, se avisa a toda la comuna.', 'If someone cancels, the job is offered to one person at a time: first whoever has cleaned for that host, then by reliability and rating. If nobody answers, everyone in the area is told.')}</p>
        {o.offers.length ? (
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {o.offers.map((x) => (
              <li key={x.id} className={row}>
                <Link href={`/app/reservas/${x.booking_id}`} className="link">{x.code}</Link>
                <span className="flex-1">{x.position}. {x.name}</span>
                {x.status === 'offered' && <span className="text-xs text-slate-600">{t('hasta', 'until')} {formatChile(x.expires_at, { hour: '2-digit', minute: '2-digit' }, locale)}</span>}
                {state(OFFER, x.status)}
              </li>
            ))}
          </ul>
        ) : <p className="muted mt-3 text-sm">{t('Nadie ha cancelado todavía. Para probarlo, entra como Marta y cancela un trabajo confirmado.', 'Nobody has cancelled yet. To try it, sign in as Marta and cancel a confirmed job.')}</p>}
      </section>

      <section className="card">
        <div className="flex flex-wrap items-center gap-2"><h2 className="h2 flex-1">{t('Avisos', 'Alerts')}</h2><span className="text-xs">{t('Correo', 'Email')}</span>{tag(emailIsReal())}<span className="text-xs">WhatsApp</span>{tag(false)}</div>
        <p className="muted mt-1 text-sm">{t(`Últimos 30 días: ${o.sent.email} correos y ${o.sent.whatsapp} WhatsApp. No se avisa de lo que la persona ya leyó en la app.`, `Last 30 days: ${o.sent.email} emails and ${o.sent.whatsapp} WhatsApp messages. Nothing is sent about what the person already read in the app.`)}</p>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {o.messages.map((m) => (
            <li key={m.id}>
              <details>
                <summary className={`${row} cursor-pointer`}>
                  <span className="w-20 font-semibold">{m.channel === 'email' ? t('Correo', 'Email') : 'WhatsApp'}</span>
                  <span className="min-w-44 flex-1">{m.name ?? m.recipient}<br /><span className="text-xs text-slate-600">{m.subject || (m.body.length > 90 ? `${m.body.slice(0, 90)}…` : m.body)}</span></span>
                  {state(MESSAGE, m.status)}
                </summary>
                <p className="mb-3 whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-xs">{m.body}</p>
              </details>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <div className="flex flex-wrap items-center gap-2"><h2 className="h2 flex-1">{t('Boletas de Naki', "Naki's receipts")} · {o.period}</h2>{tag(false)}</div>
        <p className="muted mt-1 text-sm">{t('Un documento por la tarifa del anfitrión y otro por la comisión del limpiador, al cerrar cada limpieza. Los simulados no existen en el SII y no tienen validez.', "One document for the host's fee and one for the cleaner's commission, when each cleaning is closed. Simulated ones don't exist at the SII (Chile's tax agency) and aren't valid.")}</p>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          {([[t('Documentos', 'Documents'), o.month.documents], [t('Neto', 'Net'), formatCLP(o.month.net)], ['IVA', formatCLP(o.month.iva)], ['Total', formatCLP(o.month.total)]] as const).map(([k, v]) => (
            <div key={k}><dt className="text-xs text-slate-600">{k}</dt><dd className="text-lg font-bold tabular-nums">{v}</dd></div>
          ))}
        </dl>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {o.documents.map((x) => (
            <li key={x.folio} className={row}><span className="w-20 font-semibold">{x.folio}</span><span className="flex-1">{x.code} · {x.concept === 'client_fee' ? t('Tarifa', 'Fee') : t('Comisión', 'Commission')} · {x.recipient}</span><b className="tabular-nums">{formatCLP(x.total)}</b></li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <form action={saveAccountantAction} className="flex flex-wrap items-end gap-2">
            <label className="label">{t('Correo del contador', "Accountant's email")}<input name="email" type="email" className="input w-64" maxLength={200} defaultValue={o.accountant ?? ''} placeholder="contador@ejemplo.cl" /></label>
            <button className="btn">{t('Guardar', 'Save')}</button>
          </form>
          <form action={sendReportAction}><button className="btn">{t('Enviar resumen ahora', 'Send summary now')}</button></form>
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
