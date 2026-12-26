import Link from 'next/link';
import { Logo } from '@/components/ui';
import { CookieSettingsLink } from '@/components/cookie-consent';
import { WaitlistForm } from './waitlist-form';
import { DEFAULT_SETTINGS as S } from '@/core/settings';
import { quote, formatCLP } from '@/core/pricing';
import { LangToggle } from '@/components/lang-toggle';
import { Apartment } from '@/components/apartment';
import { Icon } from '@/components/icon';
import { DoorGlyph } from '@/components/door';
import { RevealOnScroll } from '@/components/reveal';
import { PriceCalculator } from './price-calculator';
import { TaskStrip } from './task-strip';
import { StepScreen } from './app-preview';
import { StickyCta } from './sticky-cta';
import { RoomWindow } from '@/components/apartment-art';
import { getI18n } from '@/lib/i18n/server';
import { verseOfTheDay } from '@/lib/verses';

const example = quote({
  property: { sqm: 55, beds: 1, baths: 1 }, type: 'turnover', extras: [], equipmentBy: 'cleaner',
  mode: 'market', recurrence: 'none', startsAt: new Date(Date.UTC(2030, 0, 10)), now: new Date(Date.UTC(2030, 0, 1)),
});

export default async function Landing() {
  const { t } = await getI18n();
  const [refEs, verseEs, refEn, verseEn] = verseOfTheDay();
  const cleanerPct = Math.round((1 - S.cleanerCommissionPct) * 100);
  /** where the client's money is during each step */
  const money = [
    { where: t('En tu tarjeta', 'On your card'), cls: 'bg-slate-200' },
    { where: t('Retenida', 'On hold'), cls: 'bg-hold' },
    { where: t('Sigue retenida', 'Still on hold'), cls: 'bg-hold' },
    { where: t('Pagada al limpiador', 'Paid to the cleaner'), cls: 'bg-forest-600 text-white' },
  ];
  const steps = [
    [t('Reservas', 'Book'), t('Eliges propiedad, fecha y tipo de limpieza. Ves el precio exacto antes de confirmar.', 'Pick the property, date and type of cleaning. You see the exact price before you confirm.')],
    [t('Pago en garantía', 'Payment in escrow'), t('El proveedor de pagos retiene el monto en tu tarjeta. Nadie cobra todavía.', 'The payment provider places a hold on your card. Nobody gets paid yet.')],
    [t('Limpieza con evidencia', 'Cleaning with proof'), t('Un limpiador verificado completa el checklist por ambiente y sube fotos del resultado.', 'A verified cleaner completes the room-by-room checklist and uploads photos of the result.')],
    [t(`Apruebas en ${S.reviewHours} h`, `You approve within ${S.reviewHours} h`), t('Si todo está bien, se libera el pago. Si no, reportas el problema y el dinero sigue retenido.', 'If everything looks good, the payment is released. If not, you report the problem and the money stays on hold.')],
  ] as const;
  const faqs = [
    [t('¿Naki se queda con mi dinero?', 'Does Naki hold my money?'), t('No. El pago queda retenido por el procesador de pagos (no en una cuenta de Naki) y solo se cobra cuando el trabajo se completa. Si cancelas a tiempo, la retención se libera completa.', "No. The payment is held by the payment processor (not in a Naki account) and is only charged when the work is done. If you cancel in time, the hold is released in full.")],
    [t('¿Y si la limpieza quedó mal?', 'What if the cleaning was bad?'), t(`Tienes ${S.reviewHours} horas para reportarlo con fotos. Propones un reembolso, el limpiador puede aceptar o contraproponer, y si no hay acuerdo en ${S.autoEscalateHours} h, Soporte revisa las evidencias y decide.`, `You have ${S.reviewHours} hours to report it with photos. You propose a refund, the cleaner can accept or counter-offer, and if there's no agreement within ${S.autoEscalateHours} h, Support reviews the evidence and decides.`)],
    [t('¿Quiénes son los limpiadores?', 'Who are the cleaners?'), t(`Personas que verificaron su identidad con selfie, el registro de inhabilidades y sus referencias, y registraron su cuenta para recibir pagos. Reciben el ${cleanerPct}% del valor del servicio y el 100% de las propinas.`, `People who verified their ID with a selfie, the barred-persons registry and their references, and registered an account to get paid. They receive ${cleanerPct}% of the service price and 100% of tips.`)],
    [t('¿Puedo traer a mi propio limpiador?', 'Can I bring my own cleaner?'), t(`Sí. Con "trae tu limpiador" pagas solo ${Math.round(S.byocFeePct * 100)}% de tarifa y tu limpiador recibe el 100% del servicio, con el mismo checklist, fotos y pago retenido. Naki no cubre daños en esas limpiezas, porque no elegimos a esa persona.`, `Yes. With "bring your own cleaner" you pay only a ${Math.round(S.byocFeePct * 100)}% fee and your cleaner gets 100% of the service, with the same checklist, photos and held payment. Naki doesn't cover damage in those cleanings, because we didn't choose that person.`)],
    [t('¿Qué pasa si cancelo?', 'What if I cancel?'), t(`Gratis hasta ${S.freeCancelHours} h antes. Después se cobra el ${Math.round(S.lateCancelPct * 100)}% para compensar al limpiador que reservó ese horario.`, `Free up to ${S.freeCancelHours} h before. After that, ${Math.round(S.lateCancelPct * 100)}% is charged to compensate the cleaner who reserved that slot.`)],
  ] as const;
  const forHosts = [
    t('Precio fijo calculado por m², dormitorios y baños; sin cotizar por WhatsApp.', 'Fixed price based on m², bedrooms and bathrooms; no haggling over WhatsApp.'),
    t('Checklist por ambiente y fotos del antes y después en cada limpieza.', 'Room-by-room checklist and before-and-after photos on every cleaning.'),
    t('Códigos de acceso visibles solo para el limpiador asignado, solo cerca del servicio.', 'Access codes visible only to the assigned cleaner, and only close to the job.'),
    t('Varias propiedades, solicitudes directas a tus limpiadores favoritos y tu calendario de Airbnb conectado.', 'Multiple properties, direct requests to your favorite cleaners and your Airbnb calendar connected.'),
  ];
  const forHomes = [
    t('Limpieza regular o profunda de tu casa, departamento u oficina, cuando la necesites (también de tarde o fin de semana).', 'Regular or deep cleaning of your house, apartment or office, whenever you need it (evenings and weekends too).'),
    t('Personas verificadas, con checklist por ambiente y fotos del resultado.', 'Verified people, with a room-by-room checklist and photos of the result.'),
    t('Pagas solo cuando apruebas el trabajo; si algo no quedó bien, el pago sigue retenido.', 'You only pay when you approve the work; if something isn’t right, the payment stays on hold.'),
    t('Precio fijo según el tamaño de tu hogar, sin cotizar.', 'Fixed price based on the size of your home, no quotes needed.'),
  ];
  const forCleaners = [
    t(`Recibes el ${Math.round((1 - S.cleanerCommissionPct) * 100)}% del servicio y el 100% de las propinas.`, `You get ${Math.round((1 - S.cleanerCommissionPct) * 100)}% of the service and 100% of tips.`),
    t('El pago del cliente está asegurado antes de que salgas de tu casa.', 'The client’s payment is secured before you leave home.'),
    t(`Si el cliente no responde en ${S.reviewHours} h, tu pago se libera automáticamente.`, `If the client doesn’t respond within ${S.reviewHours} h, your payment is released automatically.`),
    t('Compensación si el cliente cancela a última hora.', 'Compensation if the client cancels at the last minute.'),
    t('Tú eliges qué trabajos tomar y puedes cancelar sin costo con 24 h de anticipación. Sin multas.', 'You choose which jobs to take and can cancel for free with 24 h notice. No fines.'),
  ];
  const trust = [
    [t('Personas verificadas', 'Verified people'), t('Identidad con selfie, registro de inhabilidades y referencias, revisados por nuestro equipo antes del primer trabajo. Quien además muestra su certificado de antecedentes lleva una insignia.', 'ID with selfie, barred-persons registry and references, checked by our team before the first job. Those who also show their criminal record certificate carry a badge.')],
    [t('Código de conducta firmado', 'Signed code of conduct'), t('Prohíbe tomar o revisar objetos personales, entrar acompañado o usar la propiedad. Las faltas graves cierran la cuenta.', 'No taking or going through personal belongings, no bringing anyone along, no using the property. Serious breaches close the account.')],
    [t('Todo queda registrado', 'Everything is on record'), t('Hora de llegada, fotos del antes y el después, checklist y mensajes. Sirven de evidencia si algo pasa.', 'Arrival time, before and after photos, checklist and messages. They serve as evidence if something happens.')],
    [t('Si falta algo, Soporte actúa', 'If something is missing, Support acts'), t('Reportas desde la reserva y el caso pasa directo a Soporte, con el pago retenido mientras se revisa.', 'You report it from the booking and the case goes straight to Support, with the payment on hold while it is reviewed.')],
  ] as const;
  return (
    <main>
      <RevealOnScroll />
      <StickyCta />
      <header className="landing-header sticky top-0 z-30 bg-hero">
        <nav className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-3 sm:px-6 lg:gap-1">
          <Link href="/" className="mr-auto"><Logo className="h-10 sm:h-12" /></Link>
          {([['#como-funciona', t('Cómo funciona', 'How it works')], ['#precio', t('Precio', 'Price')], ['#preguntas', t('Preguntas', 'Questions')]] as const).map(([href, label]) => (
            <a key={href} href={href} className="hidden rounded-lg px-3 py-2 text-sm font-semibold hover:bg-white/50 lg:block">{label}</a>
          ))}
          <span className="lg:mx-2"><LangToggle /></span>
          <Link href="/ingresar" className="btn border-0">{t('Ingresar', 'Sign in')}</Link>
          <span className="hidden sm:block lg:ml-1"><Link href="/ingresar?registro=1" data-track="crear-cuenta" className="btn-primary">{t('Crear cuenta', 'Sign up')}</Link></span>
        </nav>
      </header>
      <section data-has-cta className="bg-hero">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col pb-12 pt-5 sm:pt-8 lg:grid lg:grid-cols-[1fr_1.12fr] lg:items-center lg:gap-10 lg:pb-20 lg:pt-8">
            <div className="max-lg:contents">
              <h1 className="wipe-in max-lg:order-1 text-[clamp(2.75rem,14vw,3.4rem)] font-extrabold leading-[0.95] tracking-[-0.03em] sm:text-7xl lg:text-[5.4rem]">{t('Pagas cuando quedó limpio.', 'You pay once it’s clean.')}</h1>
              <p className="mt-4 max-lg:order-3 lg:mt-6 max-w-[34rem] text-lg leading-relaxed">
                {t('Limpiadores verificados para tu Airbnb, tu hogar o tu oficina en Chile. Cada ambiente tiene su checklist y sus fotos, y tu pago queda retenido hasta que apruebas el trabajo.', 'Verified cleaners for your Airbnb, home or office in Chile. Every room gets its own checklist and photos, and your payment stays on hold until you approve the work.')}
              </p>
              <div className="mt-6 grid gap-3 max-lg:order-3 sm:flex sm:flex-wrap lg:mt-8">
                <Link href="/ingresar?registro=1&rol=client" data-track="reservar" className="btn-primary btn-lg pr-5">{t('Reservar una limpieza', 'Book a cleaning')}<DoorGlyph /></Link>
                <Link href="/ingresar?registro=1&rol=cleaner" data-track="quiero-trabajar" className="btn btn-lg border-0">{t('Quiero trabajar limpiando', 'I want to work as a cleaner')}</Link>
              </div>
            </div>
            <div className="max-lg:contents">
              <Apartment total={example.total} />
              <p className="mt-3 text-sm max-lg:order-5">{t('Toca un ambiente para limpiarlo. Es el checklist y el precio real de un depto de 55 m², 1 dormitorio y 1 baño.', 'Tap a room to clean it. This is the real checklist and price for a 55 m², 1-bed, 1-bath apartment.')}</p>
            </div>
          </div>
        </div>
      </section>

      <TaskStrip />

      <section id="como-funciona" className="scroll-mt-16 overflow-hidden bg-white">
        <div className="mx-auto max-w-6xl px-4 pt-16 sm:px-6 lg:pt-20">
          <h2 className="max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">{t('Dónde está tu plata en cada paso', 'Where your money is at each step')}</h2>
          <ol className="steps mt-10 flex snap-x snap-mandatory overflow-x-auto max-lg:-mx-4 max-lg:scroll-px-4 max-lg:px-4 max-lg:pb-2 sm:max-lg:-mx-6 sm:max-lg:scroll-px-6 sm:max-lg:px-6 lg:grid lg:grid-cols-4 lg:overflow-visible" tabIndex={0} aria-label={t('Los cuatro pasos', 'The four steps')}>
            {steps.map(([title, d], i) => (
              <li key={i} data-reveal="step" style={{ '--i': i } as React.CSSProperties} className="flex w-[78vw] max-w-80 shrink-0 snap-start flex-col lg:w-auto lg:max-w-none">
                <div className={`money-bar px-4 py-3 text-sm font-semibold ${money[i].cls} ${i === 0 ? 'rounded-l-lg' : ''} ${i === 3 ? 'rounded-r-lg' : ''}`}>
                  <span className="flex items-center gap-2">{(i === 1 || i === 2) && <Icon name="lock" className="size-4" />}{i === 3 && <Icon name="check" className="size-4" />}{money[i].where}</span>
                </div>
                <div className="flex flex-1 flex-col pr-5 lg:pr-6">
                  <h3 className="mt-4 text-xl font-bold">{i + 1}. {title}</h3>
                  <p className="mb-auto mt-1.5 text-slate-600">{d}</p>
                  <StepScreen step={i} total={example.total} />
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="precio" data-has-cta className="scroll-mt-16 bg-brand-100">
        <div className="mx-auto max-w-6xl px-4 py-16 lg:py-20 sm:px-6">
          <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">{t('Calcula tu precio', 'Work out your price')}</h2>
          <p className="mb-8 mt-3 max-w-2xl text-lg text-slate-700">{t('Es el mismo cálculo que usamos al reservar. No hay que cotizar por WhatsApp.', 'It’s the same calculation we use when you book. No haggling over WhatsApp.')}</p>
          <PriceCalculator />
        </div>
      </section>

      <section className="bg-white">
        <div className="mx-auto grid max-w-6xl gap-14 px-4 py-16 lg:py-20 sm:px-6 md:grid-cols-2">
          {([[t('Para anfitriones', 'For hosts'), forHosts], [t('Para tu hogar u oficina', 'For your home or office'), forHomes]] as const).map(([title, items], i) => (
            <div key={i}>
              <div data-reveal="room" className="mb-6"><RoomWindow at={i ? [29, 47] : [77, 48]} zoom={2.15} ratio={16 / 9} className="rounded-2xl" sizes="(min-width: 768px) 1150px, 200vw" /></div>
              <h2 className="text-3xl font-bold tracking-tight">{title}</h2>
              <ul data-reveal="ticks" className="mt-5 divide-y divide-slate-200 text-slate-700">
                {items.map((x) => <li key={x} className="flex gap-3 py-3.5"><Icon name="check" className="mt-0.5 size-5 stroke-[2.6] text-forest-500" />{x}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-hero-200">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 lg:py-20 sm:px-6 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">{t('Tu casa queda en buenas manos', 'Your home is in good hands')}</h2>
            <p className="mt-5 max-w-md text-lg text-slate-700">{t('Lee las', 'Read the')} <Link href="/conducta" className="link">{t('verificaciones y reglas', 'checks and rules')}</Link> {t('que acepta cada limpiador antes de su primer trabajo, y quién responde si algo se daña.', 'every cleaner accepts before their first job, and who answers if something gets damaged.')}</p>
          </div>
          <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {trust.map(([title, d]) => (
              <div key={title} className="border-t-2 border-ink pt-4">
                <dt className="font-display text-xl font-bold">{title}</dt>
                <dd className="mt-1.5 text-slate-700">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section data-has-cta className="bg-forest-600 text-white">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 lg:py-20 sm:px-6 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">{t('¿Trabajas limpiando? Aquí sales de tu casa con el pago asegurado.', 'Do you clean for a living? Here you leave home with your pay secured.')}</h2>
            <p className="mt-6 max-w-md text-lg text-forest-100">
              {t('En el depto del ejemplo, el servicio vale', 'For the example apartment, the service costs')} {formatCLP(example.service)} {t('y tú recibes', 'and you get')} <b className="text-hero">{formatCLP(example.cleanerPay)}</b>.
            </p>
            <div data-reveal="share" aria-hidden className="mt-5 max-w-md overflow-hidden rounded-lg bg-white/15">
              <div className="share-bar flex h-11 items-center rounded-lg bg-hero px-4 font-display text-lg font-bold text-ink" style={{ width: `${(100 * example.cleanerPay) / example.service}%` }}>{cleanerPct}%</div>
            </div>
            <Link href="/ingresar?registro=1&rol=cleaner" data-track="quiero-trabajar" className="btn-hero btn-lg mt-8">{t('Quiero trabajar limpiando', 'I want to work as a cleaner')}</Link>
          </div>
          <ul data-reveal="ticks" className="divide-y divide-white/20 text-lg">
            {forCleaners.map((x) => <li key={x} className="flex gap-3 py-4 first:pt-0"><Icon name="check" className="mt-1 size-5 stroke-[2.6] text-hero" />{x}</li>)}
          </ul>
        </div>
      </section>

      <section id="lista-de-espera" data-has-cta className="scroll-mt-20 bg-brand-100">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 lg:py-20 sm:px-6 md:grid-cols-2">
          <div>
            <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">{t('Súmate a la lista de espera', 'Join the waitlist')}</h2>
            <p className="mt-5 max-w-md text-lg text-slate-700">{t('Estamos abriendo Naki por comunas. Déjanos tu correo y te avisamos apenas llegue a la tuya.', "We're opening Naki one district at a time. Leave your email and we'll let you know as soon as it reaches yours.")}</p>
            <p className="mt-4 max-w-md text-slate-600">{t('¿Limpias casas o departamentos? Inscríbete también: estamos formando el primer equipo verificado.', 'Do you clean homes or apartments? Sign up too: we are building our first verified team.')}</p>
          </div>
          <WaitlistForm />
        </div>
      </section>

      <section id="preguntas" className="mx-auto grid max-w-6xl scroll-mt-16 gap-8 px-4 py-16 lg:py-20 sm:px-6 lg:grid-cols-[1fr_1.6fr]">
        <h2 className="text-4xl font-bold tracking-tight">{t('Preguntas frecuentes', 'FAQ')}</h2>
        <div className="divide-y divide-slate-300 border-y border-slate-300">
          {faqs.map(([q, a]) => (
            <details key={q} className="faq group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">{q}<Icon name="plus" className="size-5 transition-transform group-open:rotate-45" /></summary>
              <p className="max-w-[65ch] pb-5 leading-relaxed text-slate-600">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <footer data-has-cta className="bg-forest-900 text-forest-100">
        <div className="mx-auto grid max-w-6xl grid-cols-2 items-center gap-x-6 gap-y-1 px-4 py-10 text-sm *:py-2 sm:flex sm:flex-wrap sm:gap-y-4 sm:px-6">
          <Logo dark className="h-12" />
          <span>© {new Date().getFullYear()} Naki SpA {t('(en formación)', '(being incorporated)')}</span>
          <span className="hidden flex-1 sm:block" />
          <a className="hover:text-white hover:underline" href="https://instagram.com/nakichile" target="_blank" rel="noopener noreferrer">@nakichile</a>
          <Link className="hover:text-white hover:underline" href="/conducta">{t('Conducta y verificación', 'Conduct and vetting')}</Link>
          <Link className="hover:text-white hover:underline" href="/terminos">{t('Términos', 'Terms')}</Link>
          <Link className="hover:text-white hover:underline" href="/privacidad">{t('Privacidad', 'Privacy')}</Link>
          <CookieSettingsLink className="cursor-pointer text-left hover:text-white hover:underline" />
        </div>
        <figure aria-label={t('Versículo del día', 'Verse of the day')} className="ml-auto w-fit max-w-72 px-4 pb-4 text-right text-xs leading-snug text-forest-200">
          <blockquote className="text-pretty">{t(verseEs, verseEn)}</blockquote>
          <figcaption className="mt-0.5 font-semibold">{t(refEs, refEn)}</figcaption>
        </figure>
      </footer>
    </main>
  );
}
