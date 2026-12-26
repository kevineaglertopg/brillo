import Link from 'next/link';
import { Logo } from '@/components/ui';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t('Política de privacidad', 'Privacy policy') };
}

export default async function Privacy() {
  const { lang } = await getI18n();
  if (lang === 'en') return <PrivacyEn />;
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
          <li><b>Cuenta bancaria de los limpiadores:</b> banco, tipo y número. Solo para transferirles sus pagos; la ven el limpiador (con el número oculto) y la administración de Naki.</li>
          <li><b>Avisos:</b> te escribimos por correo sobre tus reservas y, solo si lo aceptas, por WhatsApp a tu celular. Puedes desactivarlos en Notificaciones.</li>
          <li><b>Consultas a Soporte:</b> tus mensajes y las respuestas, incluidas las automáticas.</li>
          <li><b>Limpiadores:</b> RUT, cédula, selfie, referencias y, si deciden mostrarlo, certificado de antecedentes. De cada verificación se guarda solo el resultado y la fecha. Solo para verificar identidad e idoneidad (base: consentimiento y ejecución del contrato). Se conservan el tiempo mínimo necesario.</li>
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

/** English version, for convenience. The Spanish text prevails. */
function PrivacyEn() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link href="/"><Logo /></Link>
      <div role="note" className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        <b>DRAFT.</b> Must be reviewed in light of Law 21.719 (in force since December 2026) before launch. This English version is a courtesy translation; the Spanish version prevails.
      </div>
      <article className="mt-6 space-y-5 text-[15px] leading-relaxed text-slate-700 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-ink">
        <h1 className="h1 text-ink">Privacy policy</h1>
        <h2>What data we process and why</h2>
        <ul className="list-disc pl-6">
          <li><b>Account:</b> name, email, phone. To run the service and contact you.</li>
          <li><b>Properties:</b> address, features and access instructions. To calculate the price and make the service possible. Access details are only shown to the assigned cleaner, close to the date.</li>
          <li><b>Cleaners’ bank account:</b> bank, type and number. Only to transfer their payouts; seen by the cleaner (with the number hidden) and by Naki’s administration.</li>
          <li><b>Alerts:</b> we email you about your bookings and, only if you agree, message your mobile on WhatsApp. You can turn them off under Notifications.</li>
          <li><b>Support questions:</b> your messages and the replies, including automatic ones.</li>
          <li><b>Cleaners:</b> RUT (tax ID), ID card, selfie, references and, if they choose to show it, background check certificate. For each check only the result and the date are kept. Only to verify identity and suitability (basis: consent and performance of the contract). Kept for the minimum time needed.</li>
          <li><b>Evidence:</b> before and after photos, checklist and messages. To prove the service and resolve claims. We recommend not photographing people or documents.</li>
          <li><b>Waitlist:</b> email, name, district and type of client. Only to tell you when we launch in your district (basis: consent). You can ask us to delete it at any time.</li>
          <li><b>Service safety:</b> incident reports (damage, missing items, safety problems) and the record of each job. To investigate claims and protect clients and cleaners; they may be handed to the authorities if required or if there may be a crime.</li>
          <li><b>Payments:</b> Naki doesn’t store card details; the payment provider processes them. We keep transaction IDs and amounts.</li>
        </ul>
        <h2 id="cookies">Cookies</h2>
        <p>On your first visit we ask which cookies you accept. You can change your choice at any time under <b>Cookie preferences</b> at the bottom of the page.</p>
        <ul className="list-disc pl-6">
          <li><b>Necessary (always on):</b> your account session, sign-in security and your cookie choice (<code>naki_consent</code>, 6 months). The site doesn’t work without them.</li>
          <li><b>Metrics (only if you accept):</b> <code>naki_vid</code>, a random identifier that lasts 12 months. With it we count visits, page views, where people come from (for example, Instagram) and which buttons they use. We don’t store your IP address or use it for advertising, and the data is deleted after 13 months. If you decline or withdraw consent, we delete the cookie and stop recording your visits.</li>
        </ul>
        <h2>Who we share it with</h2>
        <p>The other party to each booking (only what’s needed), the payment provider, the infrastructure provider (database and storage) and authorities when the law requires it. We don’t sell personal data.</p>
        <h2>Security</h2>
        <p>Row-level access control in the database, short-lived signed URLs for photos, encryption in transit and an audit log of sensitive actions.</p>
        <h2>Your rights</h2>
        <p>Access, rectification, erasure, objection, portability and blocking. Write to us at privacidad@naki.cl.</p>
      </article>
    </main>
  );
}
