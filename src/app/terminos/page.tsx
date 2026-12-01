import Link from 'next/link';
import { Logo } from '@/components/ui';
import { DEFAULT_SETTINGS as S } from '@/core/settings';

export const metadata = { title: 'Términos y condiciones' };

const pct = (n: number) => `${Math.round(n * 100)}%`;

export default function Terms() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link href="/"><Logo /></Link>
      <div role="note" className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <b>BORRADOR.</b> Este texto describe cómo funciona la plataforma y debe ser revisado por un abogado en Chile antes del lanzamiento
        (Ley 19.496 del Consumidor, Ley 21.431 de trabajadores de plataformas digitales, Ley 21.719 de protección de datos y normativa de medios de pago).
      </div>
      <article className="mt-6 space-y-5 text-[15px] leading-relaxed text-slate-700 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-ink">
        <h1 className="h1 text-ink">Términos y condiciones de uso</h1>
        <p>Versión 2026-12 (borrador). Brillo SpA (en formación), en adelante “Brillo”, opera una plataforma que conecta a anfitriones y administradores de propiedades (“Clientes”) con personas que prestan servicios de limpieza de forma independiente (“Limpiadores”).</p>

        <h2>1. Rol de Brillo</h2>
        <p>Brillo intermedia la contratación del servicio de limpieza, entrega herramientas (checklist, fotos, mensajería, resolución de reclamos) y actúa como <b>mandatario de cobro</b> del Limpiador: recibe, a través de un proveedor de servicios de pago autorizado, el pago del Cliente por cuenta del Limpiador y lo entrega a este descontando la comisión de Brillo. Brillo no capta dinero del público ni mantiene saldos de usuarios.</p>

        <h2>2. Precio y tarifas</h2>
        <p>El precio del servicio se calcula según superficie, dormitorios, baños, tipo de limpieza, extras y urgencia, y se informa antes de confirmar. El Cliente paga además una tarifa de servicio de Brillo ({pct(S.clientFeePct)}; {pct(S.recurringFeePct)} en reservas recurrentes; {pct(S.byocFeePct)} si trae a su propio limpiador). Brillo retiene una comisión de {pct(S.cleanerCommissionPct)} del valor del servicio al Limpiador (0% si el Cliente trae a su propio limpiador). Las propinas se entregan íntegras al Limpiador.</p>

        <h2>3. Pago en garantía</h2>
        <p>Al confirmar una reserva, el proveedor de pagos <b>autoriza</b> (retiene) el monto total en el medio de pago del Cliente. Si faltan más de {S.authorizeDaysBefore} días para el servicio, el proveedor puede cobrar el monto de inmediato y mantenerlo pendiente de liquidación; cualquier reembolso se hace sobre ese cobro. El monto se cobra o liquida definitivamente cuando:</p>
        <ul className="list-disc pl-6">
          <li>el Cliente aprueba la limpieza; o</li>
          <li>transcurren {S.reviewHours} horas desde que el Limpiador envía el checklist y las fotos, sin que el Cliente haya aprobado ni reportado un problema; o</li>
          <li>se cierra un reclamo según la sección 5.</li>
        </ul>

        <h2>4. Cancelaciones</h2>
        <ul className="list-disc pl-6">
          <li>El Cliente puede cancelar sin costo hasta {S.freeCancelHours} horas antes del inicio, o en cualquier momento antes de que un Limpiador acepte. La retención se libera o el cobro se reembolsa al 100%.</li>
          <li>Si cancela con menos de {S.freeCancelHours} horas y ya hay un Limpiador asignado, se cobra el {pct(S.lateCancelPct)} del total, destinado principalmente a compensar al Limpiador.</li>
          <li>Si el Limpiador cancela, Brillo busca un reemplazo sin costo adicional para el Cliente. El Limpiador puede cancelar sin consecuencias con al menos 24 horas de anticipación; las cancelaciones con menos anticipación o las inasistencias reducen su índice de cumplimiento, visible para los Clientes. Brillo no aplica multas ni descuentos por este motivo, y Soporte puede justificar cancelaciones por fuerza mayor.</li>
        </ul>

        <h2>5. Reclamos y reembolsos</h2>
        <p>Dentro del plazo de revisión, el Cliente puede reportar un problema indicando el motivo, una descripción, fotos y el porcentaje de reembolso que solicita. Mientras el reclamo está abierto, el pago permanece retenido. El Limpiador puede aceptar la propuesta, contraproponer o solicitar revisión de Soporte. Si no hay acuerdo en {S.autoEscalateHours} horas, el caso pasa automáticamente a Soporte, que decide en base a las evidencias (checklist, fotos con fecha, mensajes e historial) y comunica su decisión fundada a ambas partes. Esta instancia no reemplaza los derechos del Cliente ante el SERNAC ni ante los tribunales competentes.</p>

        <h2>6. Limpiadores</h2>
        <p>Los Limpiadores prestan servicios de manera independiente, sin exclusividad: eligen libremente qué trabajos aceptar, sus horarios y sus comunas, y pueden prestar servicios a terceros fuera de la plataforma. Para operar deben verificar su identidad, presentar certificado de antecedentes y registrar una cuenta para recibir pagos y su RUT. Brillo les informa el monto que recibirán antes de aceptar cada trabajo. [Pendiente de revisión legal: obligaciones de la Ley 21.431, cotizaciones, seguro de accidentes y emisión de boletas de honorarios.]</p>

        <h2>7. Acceso a las propiedades</h2>
        <p>La dirección exacta y las instrucciones de acceso solo se muestran al Limpiador asignado, desde 48 horas antes del servicio y mientras la reserva esté activa. El Limpiador se obliga a usarlas exclusivamente para el servicio.</p>

        <h2>8. Daños</h2>
        <p>Los daños a la propiedad deben reportarse dentro del plazo de revisión con evidencia. [Pendiente: límites de responsabilidad y seguro de responsabilidad civil.]</p>

        <h2>9. Contacto</h2>
        <p>soporte@brillo.cl</p>
      </article>
    </main>
  );
}
