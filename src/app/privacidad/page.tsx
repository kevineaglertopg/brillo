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
          <li><b>Pagos:</b> Brillo no almacena datos de tarjetas; los procesa el proveedor de pagos. Guardamos identificadores de transacción y montos.</li>
        </ul>
        <h2>Con quién los compartimos</h2>
        <p>Con la otra parte de cada reserva (solo lo necesario), el proveedor de pagos, el proveedor de infraestructura (base de datos y almacenamiento) y autoridades cuando la ley lo exija. No vendemos datos personales.</p>
        <h2>Seguridad</h2>
        <p>Control de acceso por fila en la base de datos, URLs firmadas de corta duración para las fotos, cifrado en tránsito y registro de auditoría de acciones sensibles.</p>
        <h2>Tus derechos</h2>
        <p>Acceso, rectificación, supresión, oposición, portabilidad y bloqueo. Escríbenos a privacidad@brillo.cl.</p>
      </article>
    </main>
  );
}
