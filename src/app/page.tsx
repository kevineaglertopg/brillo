import Link from 'next/link';
import { Logo } from '@/components/ui';
import { CookieSettingsLink } from '@/components/cookie-consent';
import { WaitlistForm } from './waitlist-form';
import { DEFAULT_SETTINGS as S } from '@/core/settings';
import { quote, formatCLP } from '@/core/pricing';

const example = quote({
  property: { sqm: 55, beds: 1, baths: 1 }, type: 'turnover', extras: [], equipmentBy: 'cleaner',
  mode: 'market', recurrence: 'none', startsAt: new Date(Date.UTC(2030, 0, 10)), now: new Date(Date.UTC(2030, 0, 1)),
});

const steps = [
  ['Reservas', 'Eliges propiedad, fecha y tipo de limpieza. Ves el precio exacto antes de confirmar.'],
  ['Pago en garantía', 'El proveedor de pagos retiene el monto en tu tarjeta. Nadie cobra todavía.'],
  ['Limpieza con evidencia', 'Un limpiador verificado completa el checklist por ambiente y sube fotos del resultado.'],
  [`Apruebas en ${S.reviewHours} h`, 'Si todo está bien, se libera el pago. Si no, reportas el problema y el dinero sigue retenido.'],
] as const;

const trust = [
  ['Personas verificadas', 'Cédula, selfie y certificado de antecedentes revisados por nuestro equipo antes del primer trabajo.'],
  ['Código de conducta firmado', 'Prohíbe tomar o revisar objetos personales, entrar acompañado o usar la propiedad. Las faltas graves cierran la cuenta.'],
  ['Todo queda registrado', 'Hora de llegada, fotos del antes y el después, checklist y mensajes. Sirven de evidencia si algo pasa.'],
  ['Si falta algo, Soporte actúa', 'Reportas desde la reserva y el caso pasa directo a Soporte, con el pago retenido mientras se revisa.'],
] as const;

const faqs = [
  ['¿Naki se queda con mi dinero?', 'No. El pago queda retenido por el procesador de pagos (no en una cuenta de Naki) y solo se cobra cuando el trabajo se completa. Si cancelas a tiempo, la retención se libera completa.'],
  ['¿Y si la limpieza quedó mal?', `Tienes ${S.reviewHours} horas para reportarlo con fotos. Propones un reembolso, el limpiador puede aceptar o contraproponer, y si no hay acuerdo en ${S.autoEscalateHours} h, Soporte revisa las evidencias y decide.`],
  ['¿Quiénes son los limpiadores?', 'Personas que verificaron identidad, selfie y antecedentes, y registraron su cuenta para recibir pagos. Reciben el 88% del valor del servicio y el 100% de las propinas.'],
  ['¿Puedo traer a mi propio limpiador?', `Sí. Con "trae tu limpiador" pagas solo ${Math.round(S.byocFeePct * 100)}% de tarifa y tu limpiador recibe el 100% del servicio, con el mismo checklist, fotos y garantía.`],
  ['¿Qué pasa si cancelo?', `Gratis hasta ${S.freeCancelHours} h antes. Después se cobra el ${Math.round(S.lateCancelPct * 100)}% para compensar al limpiador que reservó ese horario.`],
] as const;

export default function Landing() {
  return (
    <main>
      <section className="relative overflow-hidden bg-night text-white">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,#17306b,transparent_60%),radial-gradient(circle_at_90%_80%,#0d948855,transparent_50%)]" />
        <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-6 sm:px-6">
          <nav className="flex items-center justify-between">
            <Logo dark />
            <div className="flex gap-2">
              <Link href="/ingresar" className="btn border-white/20 bg-white/5 text-white hover:bg-white/10">Ingresar</Link>
              <Link href="/ingresar?registro=1" data-track="crear-cuenta" className="btn-primary hidden sm:inline-flex">Crear cuenta</Link>
            </div>
          </nav>
          <div className="mt-16 max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-widest text-teal-300">Santiago · Airbnb, hogares y oficinas</p>
            <h1 className="mt-3 text-4xl font-extrabold leading-[1.05] sm:text-6xl">Limpiezas impecables para tu Airbnb o tu hogar. Pagas solo cuando quedan bien.</h1>
            <p className="mt-5 text-lg text-slate-300">
              Limpiadores verificados, checklist por ambiente con fotos y pago retenido en garantía hasta que apruebas el trabajo. Para anfitriones, administradores de propiedades, hogares y oficinas.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/ingresar?registro=1&rol=client" data-track="reservar" className="btn-primary px-6 py-3 text-base">Reservar una limpieza</Link>
              <Link href="/ingresar?registro=1&rol=cleaner" data-track="quiero-trabajar" className="btn border-white/20 bg-white/5 px-6 py-3 text-base text-white hover:bg-white/10">Quiero trabajar limpiando</Link>
            </div>
            <p className="mt-6 text-sm text-slate-400">
              Ejemplo: depto 1D/1B de 55 m² → <b className="text-white">{formatCLP(example.total)}</b> todo incluido.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-3xl font-bold tracking-tight">Cómo funciona la garantía</h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(([t, d], i) => (
            <li key={t} className="card">
              <span className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-indigo-500 text-sm font-bold text-white">{i + 1}</span>
              <h3 className="mt-3 font-semibold">{t}</h3>
              <p className="muted mt-1 text-sm">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:px-6 md:grid-cols-3">
          <div>
            <h2 className="text-3xl font-bold tracking-tight">Para anfitriones</h2>
            <ul className="mt-5 space-y-3 text-slate-700">
              <li>✓ Precio fijo calculado por m², dormitorios y baños; sin cotizar por WhatsApp.</li>
              <li>✓ Checklist por ambiente y fotos del antes y después en cada limpieza.</li>
              <li>✓ Códigos de acceso visibles solo para el limpiador asignado, solo cerca del servicio.</li>
              <li>✓ Varias propiedades, solicitudes directas a tus limpiadores favoritos y reservas recurrentes.</li>
            </ul>
          </div>
          <div>
            <h2 className="text-3xl font-bold tracking-tight">Para tu hogar u oficina</h2>
            <ul className="mt-5 space-y-3 text-slate-700">
              <li>✓ Limpieza regular o profunda de tu casa, departamento u oficina, cuando la necesites (también de tarde o fin de semana).</li>
              <li>✓ Personas verificadas, con checklist por ambiente y fotos del resultado.</li>
              <li>✓ Pagas solo cuando apruebas el trabajo; si algo no quedó bien, el pago sigue retenido.</li>
              <li>✓ Precio fijo según el tamaño de tu hogar, sin cotizar.</li>
            </ul>
          </div>
          <div>
            <h2 className="text-3xl font-bold tracking-tight">Para limpiadores</h2>
            <ul className="mt-5 space-y-3 text-slate-700">
              <li>✓ Recibes el {Math.round((1 - S.cleanerCommissionPct) * 100)}% del servicio y el 100% de las propinas.</li>
              <li>✓ El pago del cliente está asegurado antes de que salgas de tu casa.</li>
              <li>✓ Si el cliente no responde en {S.reviewHours} h, tu pago se libera automáticamente.</li>
              <li>✓ Compensación si el cliente cancela a última hora.</li>
              <li>✓ Tú eliges qué trabajos tomar y puedes cancelar sin costo con 24 h de anticipación. Sin multas.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-3xl font-bold tracking-tight">Tu casa queda en buenas manos</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {trust.map(([t, d]) => (
            <div key={t} className="card">
              <h3 className="font-semibold">{t}</h3>
              <p className="muted mt-1 text-sm">{d}</p>
            </div>
          ))}
        </div>
        <p className="muted mt-4 text-sm">Lee el <Link href="/conducta" className="underline">código de conducta</Link> que firma cada limpiador antes de su primer trabajo.</p>
      </section>

      <section id="lista-de-espera" className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:px-6 md:grid-cols-2">
          <div>
            <h2 className="text-3xl font-bold tracking-tight">Súmate a la lista de espera</h2>
            <p className="mt-3 text-slate-600">Estamos abriendo Naki por comunas. Déjanos tu correo y te avisamos apenas llegue a la tuya.</p>
            <p className="mt-3 text-sm text-slate-500">¿Limpias casas o departamentos? Inscríbete también: estamos formando el primer equipo verificado.</p>
          </div>
          <WaitlistForm />
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <h2 className="text-3xl font-bold tracking-tight">Preguntas frecuentes</h2>
        <div className="mt-6 space-y-3">
          {faqs.map(([q, a]) => (
            <details key={q} className="card group">
              <summary className="cursor-pointer list-none font-semibold">{q}</summary>
              <p className="muted mt-2 text-sm">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-6 text-sm text-slate-500 sm:px-6">
          <Logo />
          <span>© {new Date().getFullYear()} Naki SpA (en formación)</span>
          <span className="flex-1" />
          <a href="https://instagram.com/nakichile" target="_blank" rel="noopener noreferrer">@nakichile</a>
          <Link href="/conducta">Código de conducta</Link>
          <Link href="/terminos">Términos</Link>
          <Link href="/privacidad">Privacidad</Link>
          <CookieSettingsLink />
        </div>
      </footer>
    </main>
  );
}
