import Link from 'next/link';
import { Logo } from '@/components/ui';

export const metadata = { title: 'Política de privacidad' };

export default function Privacy() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link href="/"><Logo /></Link>
      <div role="note" className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <b>BORRADOR.</b> Debe revisarse a la luz de la Ley 21.719 (vigente desde diciembre de 2026) antes del lanzamiento.
      </div>
      <article className="mt-6 space-y-5 text-[15px] leading-relaxed text-slate-700 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-ink">
        <h1 className="h1 text-ink">Política de privacidad</h1>
        <h2>Qué datos tratamos y para qué</h2>
        <ul className="list-disc pl-6">
          <li><b>Cuenta:</b> nombre, correo, teléfono. Para operar el servicio y comunicarnos contigo.</li>
          <li><b>Propiedades:</b> dirección, características e instrucciones de acceso. Para calcular el precio y permitir el servicio. El acceso se muestra solo al limpiador asignado, cerca de la fecha.</li>
          <li><b>Limpiadores:</b> RUT, cédula, selfie y certificado de antecedentes. Solo para verificar identidad e idoneidad (base: consentimiento y ejecución del contrato). Se conservan el tiempo mínimo necesario.</li>
          <li><b>Evidencias:</b> fotos del antes y después, checklist y mensajes. Para acreditar el servicio y resolver reclamos. Se recomienda no fotografiar personas ni documentos.</li>
          <li><b>Lista de espera:</b> correo, nombre, comuna y tipo de cliente. Solo para avisarte del lanzamiento en tu comuna (base: consentimiento). Puedes pedir que te borremos en cualquier momento.</li>
          <li><b>Seguridad de los servicios:</b> reportes de incidentes (daños, objetos faltantes, problemas de seguridad) y el registro de cada turno. Para investigar reclamos y proteger a clientes y limpiadores; pueden entregarse a las autoridades si lo exigen o si hay un posible delito.</li>
          <li><b>Pagos:</b> Naki no almacena datos de tarjetas; los procesa el proveedor de pagos. Guardamos identificadores de transacción y montos.</li>
        </ul>
        <h2 id="cookies">Cookies</h2>
        <p>Al entrar por primera vez te preguntamos qué cookies aceptas. Puedes cambiar tu decisión cuando quieras en <b>Preferencias de cookies</b>, al pie de la página.</p>
        <ul className="list-disc pl-6">
          <li><b>Necesarias (siempre activas):</b> la sesión de tu cuenta, la seguridad del ingreso y tu preferencia de cookies (<code>naki_consent</code>, 6 meses). Sin ellas el sitio no funciona.</li>
          <li><b>Métricas (solo si las aceptas):</b> <code>naki_vid</code>, un identificador aleatorio que dura 12 meses. Con él contamos visitas, páginas vistas, de dónde llegan las personas (por ejemplo, Instagram) y qué botones usan. No guardamos tu dirección IP ni las usamos para publicidad, y los datos se borran a los 13 meses. Si rechazas o retiras el permiso, borramos la cookie y no registramos tus visitas.</li>
        </ul>
        <h2>Con quién los compartimos</h2>
        <p>Con la otra parte de cada reserva (solo lo necesario), el proveedor de pagos, el proveedor de infraestructura (base de datos y almacenamiento) y autoridades cuando la ley lo exija. No vendemos datos personales.</p>
        <h2>Seguridad</h2>
        <p>Control de acceso por fila en la base de datos, URLs firmadas de corta duración para las fotos, cifrado en tránsito y registro de auditoría de acciones sensibles.</p>
        <h2>Tus derechos</h2>
        <p>Acceso, rectificación, supresión, oposición, portabilidad y bloqueo. Escríbenos a privacidad@naki.cl.</p>
      </article>
    </main>
  );
}
