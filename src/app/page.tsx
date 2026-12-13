import Link from 'next/link';
import { Logo } from '@/components/ui';
import { DEFAULT_SETTINGS as S } from '@/core/settings';
import { quote, formatCLP } from '@/core/pricing';
import { LangToggle } from '@/components/lang-toggle';
import { getI18n } from '@/lib/i18n/server';

const example = quote({
  property: { sqm: 55, beds: 1, baths: 1 }, type: 'turnover', extras: [], equipmentBy: 'cleaner',
  mode: 'market', recurrence: 'none', startsAt: new Date(Date.UTC(2030, 0, 10)), now: new Date(Date.UTC(2030, 0, 1)),
});

export default async function Landing() {
  const { t } = await getI18n();
  const steps = [
    [t('Reservas', 'Book'), t('Eliges propiedad, fecha y tipo de limpieza. Ves el precio exacto antes de confirmar.', 'Pick the property, date and type of cleaning. You see the exact price before you confirm.')],
    [t('Pago en garantía', 'Payment in escrow'), t('El proveedor de pagos retiene el monto en tu tarjeta. Nadie cobra todavía.', 'The payment provider places a hold on your card. Nobody gets paid yet.')],
    [t('Limpieza con evidencia', 'Cleaning with proof'), t('Un limpiador verificado completa el checklist por ambiente y sube fotos del resultado.', 'A verified cleaner completes the room-by-room checklist and uploads photos of the result.')],
    [t(`Apruebas en ${S.reviewHours} h`, `You approve within ${S.reviewHours} h`), t('Si todo está bien, se libera el pago. Si no, reportas el problema y el dinero sigue retenido.', 'If everything looks good, the payment is released. If not, you report the problem and the money stays on hold.')],
  ] as const;
  const faqs = [
    [t('¿Naki se queda con mi dinero?', 'Does Naki hold my money?'), t('No. El pago queda retenido por el procesador de pagos (no en una cuenta de Naki) y solo se cobra cuando el trabajo se completa. Si cancelas a tiempo, la retención se libera completa.', "No. The payment is held by the payment processor (not in a Naki account) and is only charged when the work is done. If you cancel in time, the hold is released in full.")],
    [t('¿Y si la limpieza quedó mal?', 'What if the cleaning was bad?'), t(`Tienes ${S.reviewHours} horas para reportarlo con fotos. Propones un reembolso, el limpiador puede aceptar o contraproponer, y si no hay acuerdo en ${S.autoEscalateHours} h, Soporte revisa las evidencias y decide.`, `You have ${S.reviewHours} hours to report it with photos. You propose a refund, the cleaner can accept or counter-offer, and if there's no agreement within ${S.autoEscalateHours} h, Support reviews the evidence and decides.`)],
    [t('¿Quiénes son los limpiadores?', 'Who are the cleaners?'), t('Personas que verificaron identidad, selfie y antecedentes, y registraron su cuenta para recibir pagos. Reciben el 88% del valor del servicio y el 100% de las propinas.', 'People who verified their ID, a selfie and a background check, and registered an account to get paid. They receive 88% of the service price and 100% of tips.')],
    [t('¿Puedo traer a mi propio limpiador?', 'Can I bring my own cleaner?'), t(`Sí. Con "trae tu limpiador" pagas solo ${Math.round(S.byocFeePct * 100)}% de tarifa y tu limpiador recibe el 100% del servicio, con el mismo checklist, fotos y garantía.`, `Yes. With "bring your own cleaner" you pay only a ${Math.round(S.byocFeePct * 100)}% fee and your cleaner gets 100% of the service, with the same checklist, photos and guarantee.`)],
    [t('¿Qué pasa si cancelo?', 'What if I cancel?'), t(`Gratis hasta ${S.freeCancelHours} h antes. Después se cobra el ${Math.round(S.lateCancelPct * 100)}% para compensar al limpiador que reservó ese horario.`, `Free up to ${S.freeCancelHours} h before. After that, ${Math.round(S.lateCancelPct * 100)}% is charged to compensate the cleaner who reserved that slot.`)],
  ] as const;
  return (
    <main>
      <section className="relative overflow-hidden bg-night text-white">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,#17306b,transparent_60%),radial-gradient(circle_at_90%_80%,#0d948855,transparent_50%)]" />
        <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-6 sm:px-6">
          <nav className="flex items-center justify-between">
            <Logo dark />
            <div className="flex items-center gap-2">
              <LangToggle dark />
              <Link href="/ingresar" className="btn border-white/20 bg-white/5 text-white hover:bg-white/10">{t('Ingresar', 'Sign in')}</Link>
              <Link href="/ingresar?registro=1" className="btn-primary hidden sm:inline-flex">{t('Crear cuenta', 'Sign up')}</Link>
            </div>
          </nav>
          <div className="mt-16 max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-widest text-teal-300">{t('Santiago · Airbnb, hogares y oficinas', 'Santiago · Airbnb, homes and offices')}</p>
            <h1 className="mt-3 text-4xl font-extrabold leading-[1.05] sm:text-6xl">{t('Limpiezas impecables para tu Airbnb o tu hogar. Pagas solo cuando quedan bien.', 'Spotless cleanings for your Airbnb or your home. You only pay when they’re done right.')}</h1>
            <p className="mt-5 text-lg text-slate-300">
              {t('Limpiadores verificados, checklist por ambiente con fotos y pago retenido en garantía hasta que apruebas el trabajo. Para anfitriones, administradores de propiedades, hogares y oficinas.', 'Verified cleaners, a room-by-room checklist with photos, and payment held in escrow until you approve the work. For hosts, property managers, homes and offices.')}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/ingresar?registro=1&rol=client" className="btn-primary px-6 py-3 text-base">{t('Reservar una limpieza', 'Book a cleaning')}</Link>
              <Link href="/ingresar?registro=1&rol=cleaner" className="btn border-white/20 bg-white/5 px-6 py-3 text-base text-white hover:bg-white/10">{t('Quiero trabajar limpiando', 'I want to work as a cleaner')}</Link>
            </div>
            <p className="mt-6 text-sm text-slate-400">
              {t('Ejemplo: depto 1D/1B de 55 m² →', 'Example: 1-bed/1-bath, 55 m² apartment →')} <b className="text-white">{formatCLP(example.total)}</b> {t('todo incluido.', 'all included.')}
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-3xl font-bold tracking-tight">{t('Cómo funciona la garantía', 'How the guarantee works')}</h2>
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
            <h2 className="text-3xl font-bold tracking-tight">{t('Para anfitriones', 'For hosts')}</h2>
            <ul className="mt-5 space-y-3 text-slate-700">
              <li>✓ {t('Precio fijo calculado por m², dormitorios y baños; sin cotizar por WhatsApp.', 'Fixed price based on m², bedrooms and bathrooms; no haggling over WhatsApp.')}</li>
              <li>✓ {t('Checklist por ambiente y fotos del antes y después en cada limpieza.', 'Room-by-room checklist and before-and-after photos on every cleaning.')}</li>
              <li>✓ {t('Códigos de acceso visibles solo para el limpiador asignado, solo cerca del servicio.', 'Access codes visible only to the assigned cleaner, and only close to the job.')}</li>
              <li>✓ {t('Varias propiedades, solicitudes directas a tus limpiadores favoritos y reservas recurrentes.', 'Multiple properties, direct requests to your favorite cleaners and recurring bookings.')}</li>
            </ul>
          </div>
          <div>
            <h2 className="text-3xl font-bold tracking-tight">{t('Para tu hogar u oficina', 'For your home or office')}</h2>
            <ul className="mt-5 space-y-3 text-slate-700">
              <li>✓ {t('Limpieza regular o profunda de tu casa, departamento u oficina, cuando la necesites (también de tarde o fin de semana).', 'Regular or deep cleaning of your house, apartment or office, whenever you need it (evenings and weekends too).')}</li>
              <li>✓ {t('Personas verificadas, con checklist por ambiente y fotos del resultado.', 'Verified people, with a room-by-room checklist and photos of the result.')}</li>
              <li>✓ {t('Pagas solo cuando apruebas el trabajo; si algo no quedó bien, el pago sigue retenido.', 'You only pay when you approve the work; if something isn’t right, the payment stays on hold.')}</li>
              <li>✓ {t('Precio fijo según el tamaño de tu hogar, sin cotizar.', 'Fixed price based on the size of your home, no quotes needed.')}</li>
            </ul>
          </div>
          <div>
            <h2 className="text-3xl font-bold tracking-tight">{t('Para limpiadores', 'For cleaners')}</h2>
            <ul className="mt-5 space-y-3 text-slate-700">
              <li>✓ {t(`Recibes el ${Math.round((1 - S.cleanerCommissionPct) * 100)}% del servicio y el 100% de las propinas.`, `You get ${Math.round((1 - S.cleanerCommissionPct) * 100)}% of the service and 100% of tips.`)}</li>
              <li>✓ {t('El pago del cliente está asegurado antes de que salgas de tu casa.', 'The client’s payment is secured before you leave home.')}</li>
              <li>✓ {t(`Si el cliente no responde en ${S.reviewHours} h, tu pago se libera automáticamente.`, `If the client doesn’t respond within ${S.reviewHours} h, your payment is released automatically.`)}</li>
              <li>✓ {t('Compensación si el cliente cancela a última hora.', 'Compensation if the client cancels at the last minute.')}</li>
              <li>✓ {t('Tú eliges qué trabajos tomar y puedes cancelar sin costo con 24 h de anticipación. Sin multas.', 'You choose which jobs to take and can cancel for free with 24 h notice. No fines.')}</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <h2 className="text-3xl font-bold tracking-tight">{t('Preguntas frecuentes', 'FAQ')}</h2>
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
          <span>© {new Date().getFullYear()} Naki SpA {t('(en formación)', '(being incorporated)')}</span>
          <span className="flex-1" />
          <a href="https://instagram.com/nakichile" target="_blank" rel="noopener noreferrer">@nakichile</a>
          <Link href="/terminos">{t('Términos', 'Terms')}</Link>
          <Link href="/privacidad">{t('Privacidad', 'Privacy')}</Link>
        </div>
      </footer>
    </main>
  );
}
