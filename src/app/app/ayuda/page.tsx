import { Badge, Empty, Flash, flashFrom } from '@/components/ui';
import { requireMe } from '@/lib/auth';
import { getSql } from '@/lib/db/postgres';
import { getI18n } from '@/lib/i18n/server';
import { myTicket, ticketQueue, type TicketMessage } from '@/lib/services/helpdesk';
import { formatChile } from '@/lib/services/time';
import { answerAction, askAction, closeAction } from './actions';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Ayuda', 'Help') };
}

export default async function Help({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMe();
  const { t } = await getI18n();
  const flash = <Flash {...await flashFrom(searchParams)} />;
  const soon = <Empty title={t('Muy pronto', 'Coming soon')}>{t('Mientras tanto, escríbenos a soporte@naki.cl.', 'In the meantime, write to soporte@naki.cl.')}</Empty>;

  if (me.role === 'support' || me.role === 'admin') {
    const queue = await ticketQueue(getSql());
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="h1">{t('Consultas', 'Questions')}</h1>
        {flash}
        <p className="muted text-sm">{t('Aquí llega solo lo que las respuestas automáticas no pueden contestar: daños, robos, seguridad, quejas y dudas nuevas.', "Only what automatic replies can't answer gets here: damage, theft, safety, complaints and new questions.")}</p>
        {!queue ? soon : !queue.length ? <Empty title={t('No hay consultas esperando', 'No questions waiting')} /> : queue.map((q) => (
          <section key={q.id} className="card space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="h2 flex-1">{q.name}</h2>
              {q.topic === 'safety' && <Badge className="bg-red-100 text-red-800">{t('Urgente', 'Urgent')}</Badge>}
              <Badge>{q.role === 'client' ? t('Anfitrión', 'Host') : t('Limpiador(a)', 'Cleaner')}</Badge>
            </div>
            <Messages items={q.messages} mine="staff" />
            <form action={answerAction} className="space-y-2">
              <input type="hidden" name="id" value={q.id} />
              <label className="label">{t('Tu respuesta', 'Your reply')}<textarea name="body" className="input min-h-20" maxLength={2000} /></label>
              <div className="flex flex-wrap gap-2">
                <button className="btn-primary">{t('Responder', 'Reply')}</button>
                <button className="btn" name="close" value="1">{t('Cerrar conversación', 'Close conversation')}</button>
              </div>
            </form>
          </section>
        ))}
      </div>
    );
  }

  const ticket = await myTicket(getSql(), me.id);
  const examples = me.role === 'client'
    ? [t('¿Hasta cuándo puedo cancelar gratis?', 'Until when can I cancel for free?'), t('¿Cuándo se cobra mi tarjeta?', 'When is my card charged?'), t('¿Cuándo es mi próxima limpieza?', 'When is my next cleaning?')]
    : [t('¿Cuándo me pagan?', 'When do I get paid?'), t('¿Qué pasa si cancelo un trabajo?', 'What happens if I cancel a job?'), t('¿Dónde cambio mi cuenta bancaria?', 'Where do I change my bank account?')];
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="h1">{t('Ayuda', 'Help')}</h1>
      {flash}
      {ticket === undefined ? soon : (
        <>
          <p className="muted text-sm">{t('Las preguntas comunes se responden al instante con un sistema automático. Lo demás lo ve una persona.', 'Common questions are answered right away by an automatic system. A person looks at the rest.')}</p>
          {ticket && (
            <section className="card space-y-3">
              <Messages items={ticket.messages} mine="user" />
              {ticket.status === 'open' && <p className="text-sm font-semibold text-amber-800">{t('Esperando a una persona de Naki.', 'Waiting for a person at Naki.')}</p>}
            </section>
          )}
          <form action={askAction} className="card space-y-3">
            <label className="label">{t('Tu consulta', 'Your question')}<textarea name="body" className="input min-h-20" required minLength={2} maxLength={1000} /></label>
            <div className="flex flex-wrap gap-2">
              <button className="btn-primary">{t('Enviar', 'Send')}</button>
              {ticket && <button formAction={closeAction} formNoValidate className="btn">{t('Listo, cerrar conversación', 'All set, close conversation')}</button>}
            </div>
          </form>
          {!ticket && (
            <div className="flex flex-wrap gap-2">
              {examples.map((x) => (
                <form key={x} action={askAction}><input type="hidden" name="body" value={x} /><button className="btn btn-sm">{x}</button></form>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

async function Messages({ items, mine }: { items: TicketMessage[]; mine: 'user' | 'staff' }) {
  const { t, locale } = await getI18n();
  const who = { user: mine === 'user' ? t('Tú', 'You') : t('Usuario', 'User'), bot: t('Respuesta automática', 'Automatic reply'), staff: t('Soporte Naki', 'Naki Support') };
  return (
    <ul className="space-y-2">
      {items.map((m) => (
        <li key={m.id} className={`max-w-[88%] rounded-xl p-3 text-sm ${m.author === mine ? 'ml-auto bg-brand-100' : 'bg-slate-100'}`}>
          <p className="text-xs font-semibold text-slate-600">{who[m.author]} · {formatChile(m.created_at, undefined, locale)}</p>
          <p className="mt-0.5 whitespace-pre-wrap break-words">{m.body}</p>
        </li>
      ))}
    </ul>
  );
}
