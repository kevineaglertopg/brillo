import Link from 'next/link';
import { Logo } from '@/components/ui';
import { formatCLP } from '@/core/pricing';
import { DEFAULT_SETTINGS as S } from '@/core/settings';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Términos y condiciones', 'Terms and conditions') };
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

export default async function Terms() {
  const { lang } = await getI18n();
  if (lang === 'en') return <TermsEn />;
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link href="/"><Logo /></Link>
      <div role="note" className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <b>BORRADOR.</b> Este texto describe cómo funciona la plataforma y debe ser revisado por un abogado en Chile antes del lanzamiento
        (Ley 19.496 del Consumidor, Ley 21.431 de trabajadores de plataformas digitales, Ley 21.719 de protección de datos y normativa de medios de pago).
      </div>
      <article className="mt-6 space-y-5 text-[15px] leading-relaxed text-slate-700 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-ink">
        <h1 className="h1 text-ink">Términos y condiciones de uso</h1>
        <p>Versión 2026-12 (borrador). Naki SpA (en formación), en adelante “Naki”, opera una plataforma que conecta a anfitriones y administradores de propiedades (“Clientes”) con personas que prestan servicios de limpieza de forma independiente (“Limpiadores”).</p>

        <h2>1. Rol de Naki</h2>
        <p>Naki intermedia la contratación del servicio de limpieza, entrega herramientas (checklist, fotos, mensajería, resolución de reclamos) y actúa como <b>mandatario de cobro</b> del Limpiador: recibe, a través de un proveedor de servicios de pago autorizado, el pago del Cliente por cuenta del Limpiador y lo entrega a este descontando la comisión de Naki. Naki no capta dinero del público ni mantiene saldos de usuarios.</p>

        <h2>2. Precio y tarifas</h2>
        <p>El precio del servicio se calcula según superficie, dormitorios, baños, tipo de limpieza, extras y urgencia, y se informa antes de confirmar. El Cliente paga además una tarifa de servicio de Naki: {pct(S.newPairFeePct)} del servicio en sus {S.newPairJobs} primeras limpiezas con cada limpiador y {pct(S.clientFeePct)} desde la siguiente con el mismo limpiador; {pct(S.recurringFeePct)} en reservas recurrentes; con un mínimo de {formatCLP(S.minFeeClp)} por limpieza. Si trae a su propio limpiador, la tarifa es {pct(S.byocFeePct)}, sin mínimo. Cuando la reserva se publica sin elegir limpiador, se informa la tarifa de primera limpieza y, si la acepta alguien con quien el Cliente ya superó ese número de limpiezas, se rebaja y se devuelve la diferencia si ya estaba cobrada. La tarifa de una reserva nunca sube después de confirmada. Naki retiene una comisión de {pct(S.cleanerCommissionPct)} del valor del servicio al Limpiador (0% si el Cliente trae a su propio limpiador). Las propinas se entregan íntegras al Limpiador.</p>

        <h2>3. Pago en garantía</h2>
        <p>El Cliente puede programar limpiezas con anticipación sin pagar. Desde {S.authorizeDaysBefore} días antes del servicio debe pagar, y el proveedor de pagos <b>autoriza</b> (retiene) el monto total en su medio de pago. La reserva queda en firme solo cuando está pagada; si no se paga {S.payDeadlineHours} horas antes del servicio, se libera sin costo. Si el Cliente prefiere pagar antes, o si un reclamo sigue abierto cuando la retención está por vencer, el proveedor cobra el monto y lo mantiene pendiente de liquidación; cualquier reembolso se hace sobre ese cobro. El monto se cobra o liquida definitivamente cuando:</p>
        <ul className="list-disc pl-6">
          <li>el Cliente aprueba la limpieza; o</li>
          <li>transcurren {S.reviewHours} horas desde que el Limpiador envía el checklist y las fotos, sin que el Cliente haya aprobado ni reportado un problema; o</li>
          <li>se cierra un reclamo según la sección 5.</li>
        </ul>

        <h2>4. Cancelaciones</h2>
        <ul className="list-disc pl-6">
          <li>El Cliente puede cancelar sin costo hasta {S.freeCancelHours} horas antes del inicio, o en cualquier momento antes de que un Limpiador acepte. La retención se libera o el cobro se reembolsa al 100%.</li>
          <li>Si cancela con menos de {S.freeCancelHours} horas y ya hay un Limpiador asignado, se cobra el {pct(S.lateCancelPct)} del total, destinado principalmente a compensar al Limpiador.</li>
          <li>Si el Limpiador cancela, Naki busca un reemplazo sin costo adicional para el Cliente. El Limpiador puede cancelar sin consecuencias con al menos 24 horas de anticipación; las cancelaciones con menos anticipación o las inasistencias reducen su índice de cumplimiento, visible para los Clientes. Naki no aplica multas ni descuentos por este motivo, y Soporte puede justificar cancelaciones por fuerza mayor.</li>
          <li>Si {S.noShowMinutes} minutos después de la hora de inicio el Limpiador no ha llegado, el Cliente puede pedir un reemplazo o cancelar con devolución del 100%. Si hizo check-in y no terminó el trabajo {S.unfinishedHours} horas después de lo previsto, el Cliente puede abrir un reclamo con el pago retenido.</li>
        </ul>

        <h2>5. Reclamos y reembolsos</h2>
        <p>Dentro del plazo de revisión, el Cliente puede reportar un problema indicando el motivo, una descripción, fotos y el porcentaje de reembolso que solicita. Mientras el reclamo está abierto, el pago permanece retenido. El Limpiador puede aceptar la propuesta, contraproponer o solicitar revisión de Soporte. Si no hay acuerdo en {S.autoEscalateHours} horas, el caso pasa automáticamente a Soporte, que decide en base a las evidencias (checklist, fotos con fecha, mensajes e historial) y comunica su decisión fundada a ambas partes. Esta instancia no reemplaza los derechos del Cliente ante el SERNAC ni ante los tribunales competentes.</p>

        <h2>6. Limpiadores</h2>
        <p>Los Limpiadores prestan servicios de manera independiente, sin exclusividad: eligen libremente qué trabajos aceptar, sus horarios y sus comunas, y pueden prestar servicios a terceros fuera de la plataforma. Para operar deben completar las verificaciones obligatorias (el certificado de antecedentes es opcional) y registrar una cuenta para recibir pagos y su RUT. Naki les informa el monto que recibirán antes de aceptar cada trabajo. [Pendiente de revisión legal: obligaciones de la Ley 21.431, cotizaciones, seguro de accidentes y emisión de boletas de honorarios.]</p>

        <h2>7. Acceso a las propiedades</h2>
        <p>La dirección exacta y las instrucciones de acceso solo se muestran al Limpiador asignado, desde 48 horas antes del servicio y mientras la reserva esté activa. El Limpiador se obliga a usarlas exclusivamente para el servicio.</p>

        <h2>8. Daños</h2>
        <p>Los daños a la propiedad deben reportarse dentro del plazo de revisión con evidencia. <b>Si el Cliente trae a su propio Limpiador, Naki no cubre daños, pérdidas ni robos</b> en esas limpiezas, porque no eligió a esa persona; se resuelven entre el Cliente y el Limpiador. Si Naki envía un reemplazo, esa limpieza sí tiene cobertura. [Pendiente: límites de responsabilidad y seguro de responsabilidad civil.]</p>

        <h2>9. Contacto</h2>
        <p>soporte@naki.cl</p>
      </article>
    </main>
  );
}

/** English version, for convenience. The Spanish text prevails. */
function TermsEn() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link href="/"><Logo /></Link>
      <div role="note" className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <b>DRAFT.</b> This text describes how the platform works and must be reviewed by a lawyer in Chile before launch
        (Consumer Law 19.496, Law 21.431 on digital platform workers, Data Protection Law 21.719 and payment regulations).
        This English version is a courtesy translation; the Spanish version prevails.
      </div>
      <article className="mt-6 space-y-5 text-[15px] leading-relaxed text-slate-700 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-ink">
        <h1 className="h1 text-ink">Terms and conditions of use</h1>
        <p>Version 2026-12 (draft). Naki SpA (being incorporated), “Naki”, runs a platform that connects hosts and property managers (“Clients”) with people who provide cleaning services independently (“Cleaners”).</p>

        <h2>1. Naki’s role</h2>
        <p>Naki brokers the hiring of the cleaning service, provides tools (checklist, photos, messaging, claim resolution) and acts as the Cleaner’s <b>collection agent</b>: through an authorized payment service provider, it receives the Client’s payment on behalf of the Cleaner and passes it on after deducting Naki’s commission. Naki does not take deposits from the public or hold user balances.</p>

        <h2>2. Price and fees</h2>
        <p>The service price is calculated from the floor area, bedrooms, bathrooms, type of cleaning, extras and urgency, and is shown before you confirm. The Client also pays a Naki service fee: {pct(S.newPairFeePct)} of the service for their first {S.newPairJobs} cleanings with each cleaner and {pct(S.clientFeePct)} after that with the same cleaner; {pct(S.recurringFeePct)} for recurring bookings; with a minimum of {formatCLP(S.minFeeClp)} per cleaning. When bringing their own cleaner, the fee is {pct(S.byocFeePct)}, with no minimum. When a booking is posted without choosing a cleaner, the first-cleanings fee is shown and, if it is accepted by someone the Client is already past that number of cleanings with, it is lowered and any difference already charged is refunded. A booking's fee never goes up after it is confirmed. Naki keeps a commission of {pct(S.cleanerCommissionPct)} of the service price from the Cleaner (0% if the Client brings their own cleaner). Tips go to the Cleaner in full.</p>

        <h2>3. Escrow payment</h2>
        <p>The Client may schedule cleanings ahead without paying. From {S.authorizeDaysBefore} days before the service the Client must pay, and the payment provider <b>authorizes</b> (holds) the total amount on their payment method. The booking is firm only once it is paid; if it is not paid {S.payDeadlineHours} hours before the service, it is released at no cost. If the Client prefers to pay earlier, or if a claim is still open when the hold is about to expire, the provider charges the amount and keeps it pending settlement; any refund is made from that charge. The amount is finally charged or settled when:</p>
        <ul className="list-disc pl-6">
          <li>the Client approves the cleaning; or</li>
          <li>{S.reviewHours} hours pass after the Cleaner submits the checklist and photos without the Client approving or reporting a problem; or</li>
          <li>a claim is closed under section 5.</li>
        </ul>

        <h2>4. Cancellations</h2>
        <ul className="list-disc pl-6">
          <li>The Client can cancel at no cost up to {S.freeCancelHours} hours before the start, or at any time before a Cleaner accepts. The hold is released or the charge is refunded 100%.</li>
          <li>If the Client cancels with less than {S.freeCancelHours} hours’ notice and a Cleaner is already assigned, {pct(S.lateCancelPct)} of the total is charged, mainly to compensate the Cleaner.</li>
          <li>If the Cleaner cancels, Naki looks for a replacement at no extra cost to the Client. The Cleaner can cancel without consequences with at least 24 hours’ notice; cancellations with less notice or no-shows lower their reliability score, which Clients can see. Naki does not apply fines or deductions for this, and Support can excuse cancellations due to emergencies.</li>
          <li>If the Cleaner has not arrived {S.noShowMinutes} minutes after the start time, the Client can ask for a replacement or cancel with a 100% refund. If the Cleaner checked in but has not finished {S.unfinishedHours} hours after the expected end, the Client can open a claim while the payment stays on hold.</li>
        </ul>

        <h2>5. Claims and refunds</h2>
        <p>Within the review period, the Client can report a problem with a reason, a description, photos and the refund percentage requested. While the claim is open, the payment stays on hold. The Cleaner can accept the proposal, make a counter-offer or ask Support to review. If there is no agreement within {S.autoEscalateHours} hours, the case goes to Support automatically, which decides based on the evidence (checklist, time-stamped photos, messages and history) and explains its decision to both parties. This process does not replace the Client’s rights before SERNAC (Chile’s consumer agency) or the courts.</p>

        <h2>6. Cleaners</h2>
        <p>Cleaners provide services independently and non-exclusively: they freely choose which jobs to accept, their hours and their areas, and may work for others outside the platform. To operate they must complete the required checks (the background check certificate is optional) and register a payout account and their RUT (Chilean tax ID). Naki tells them how much they will receive before they accept each job. [Pending legal review: Law 21.431 obligations, social security contributions, accident insurance and fee receipts.]</p>

        <h2>7. Access to properties</h2>
        <p>The exact address and access instructions are only shown to the assigned Cleaner, starting 48 hours before the service and while the booking is active. The Cleaner must use them only for the service.</p>

        <h2>8. Damage</h2>
        <p>Damage to the property must be reported within the review period with evidence. <b>If the Client brings their own Cleaner, Naki does not cover damage, losses or theft</b> in those cleanings, because it did not choose that person; the Client and the Cleaner settle them. If Naki sends a replacement, that cleaning is covered. [Pending: liability limits and liability insurance.]</p>

        <h2>9. Contact</h2>
        <p>soporte@naki.cl</p>
      </article>
    </main>
  );
}
