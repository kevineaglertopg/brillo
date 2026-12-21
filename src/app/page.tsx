import Link from 'next/link';
import { Logo } from '@/components/ui';
import { DEFAULT_SETTINGS as S } from '@/core/settings';
import { quote, formatCLP } from '@/core/pricing';
import { LangToggle } from '@/components/lang-toggle';
import { FloorPlan } from '@/components/floor-plan';
import { Icon } from '@/components/icon';
import { getDesign } from '@/lib/design-server';
import { BeforeAfter } from './heroes/before-after';
import { PriceSentence } from './heroes/price-sentence';
import { TurnoverClock } from './heroes/turnover-clock';
import { PriceCalculator } from './price-calculator';
import { getI18n } from '@/lib/i18n/server';

const example = quote({
  property: { sqm: 55, beds: 1, baths: 1 }, type: 'turnover', extras: [], equipmentBy: 'cleaner',
  mode: 'market', recurrence: 'none', startsAt: new Date(Date.UTC(2030, 0, 10)), now: new Date(Date.UTC(2030, 0, 1)),
});

export default async function Landing() {
  const { t } = await getI18n();
  const design = await getDesign();
  const cleanerPct = Math.round((1 - S.cleanerCommissionPct) * 100);
  /** where the client's money is during each step */
  const money = [
    { where: t('En tu tarjeta', 'On your card'), cls: 'bg-slate-200' },
    { where: t('Retenida', 'On hold'), cls: 'bg-hold' },
    { where: t('Sigue retenida', 'Still on hold'), cls: 'bg-hold' },
    { where: t('Pagada al limpiador', 'Paid to the cleaner'), cls: 'bg-brand-600 text-white' },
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
    [t('¿Quiénes son los limpiadores?', 'Who are the cleaners?'), t(`Personas que verificaron identidad, selfie y antecedentes, y registraron su cuenta para recibir pagos. Reciben el ${cleanerPct}% del valor del servicio y el 100% de las propinas.`, `People who verified their ID, a selfie and a background check, and registered an account to get paid. They receive ${cleanerPct}% of the service price and 100% of tips.`)],
    [t('¿Puedo traer a mi propio limpiador?', 'Can I bring my own cleaner?'), t(`Sí. Con "trae tu limpiador" pagas solo ${Math.round(S.byocFeePct * 100)}% de tarifa y tu limpiador recibe el 100% del servicio, con el mismo checklist, fotos y garantía.`, `Yes. With "bring your own cleaner" you pay only a ${Math.round(S.byocFeePct * 100)}% fee and your cleaner gets 100% of the service, with the same checklist, photos and guarantee.`)],
    [t('¿Qué pasa si cancelo?', 'What if I cancel?'), t(`Gratis hasta ${S.freeCancelHours} h antes. Después se cobra el ${Math.round(S.lateCancelPct * 100)}% para compensar al limpiador que reservó ese horario.`, `Free up to ${S.freeCancelHours} h before. After that, ${Math.round(S.lateCancelPct * 100)}% is charged to compensate the cleaner who reserved that slot.`)],
  ] as const;
  const forHosts = [
    t('Precio fijo calculado por m², dormitorios y baños; sin cotizar por WhatsApp.', 'Fixed price based on m², bedrooms and bathrooms; no haggling over WhatsApp.'),
    t('Checklist por ambiente y fotos del antes y después en cada limpieza.', 'Room-by-room checklist and before-and-after photos on every cleaning.'),
    t('Códigos de acceso visibles solo para el limpiador asignado, solo cerca del servicio.', 'Access codes visible only to the assigned cleaner, and only close to the job.'),
    t('Varias propiedades, solicitudes directas a tus limpiadores favoritos y reservas recurrentes.', 'Multiple properties, direct requests to your favorite cleaners and recurring bookings.'),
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
  const nav = (dark = false) => (
    <nav className="flex items-center justify-between">
      <Logo dark={dark} />
      <div className="flex items-center gap-2">
        <LangToggle dark={dark} />
        <Link href="/ingresar" className={`btn bg-transparent ${dark ? 'border-white/35 text-white hover:border-white hover:bg-white/10' : 'border-ink/25 hover:bg-hero-200'}`}>{t('Ingresar', 'Sign in')}</Link>
        <span className="hidden sm:block"><Link href="/ingresar?registro=1" className={dark ? 'btn-hero' : 'btn-primary'}>{t('Crear cuenta', 'Sign up')}</Link></span>
      </div>
    </nav>
  );
  const heroA = (
      <section className="bg-hero">
        <div className="mx-auto max-w-6xl px-4 pt-5 sm:px-6">
          {nav()}
          <div className="grid items-center gap-10 pb-14 pt-12 lg:grid-cols-[1fr_1.05fr] lg:gap-14 lg:pb-20 lg:pt-14">
            <div>
              <h1 className="text-[3.4rem] font-extrabold leading-[0.95] tracking-[-0.03em] sm:text-7xl lg:text-[5.4rem]">{t('Pagas cuando quedó limpio.', 'You pay once it’s clean.')}</h1>
              <p className="mt-6 max-w-[34rem] text-lg leading-relaxed">
                {t('Limpiadores verificados para tu Airbnb, tu hogar o tu oficina en Santiago. Cada ambiente tiene su checklist y sus fotos, y tu pago queda retenido hasta que apruebas el trabajo.', 'Verified cleaners for your Airbnb, home or office in Santiago. Every room gets its own checklist and photos, and your payment stays on hold until you approve the work.')}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/ingresar?registro=1&rol=client" className="btn-primary px-6 py-3.5 text-base">{t('Reservar una limpieza', 'Book a cleaning')}</Link>
                <Link href="/ingresar?registro=1&rol=cleaner" className="btn border-ink/25 bg-transparent px-6 py-3.5 text-base hover:bg-hero-200">{t('Quiero trabajar limpiando', 'I want to work as a cleaner')}</Link>
              </div>
            </div>
            <div>
              <FloorPlan total={example.total} />
              <p className="mt-3 text-sm">{t('Toca un ambiente para limpiarlo. Es el checklist y el precio real de un depto de 55 m², 1 dormitorio y 1 baño.', 'Tap a room to clean it. This is the real checklist and price for a 55 m², 1-bed, 1-bath apartment.')}</p>
            </div>
          </div>
        </div>
      </section>
  );
  const steps_ = (
      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 className="max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">{t('Dónde está tu plata en cada paso', 'Where your money is at each step')}</h2>
          <ol className="mt-10 grid gap-8 lg:grid-cols-4 lg:gap-0">
            {steps.map(([title, d], i) => (
              <li key={title} className="lg:pr-6 lg:last:pr-0">
                <div className={`px-4 py-3 text-sm font-semibold max-lg:rounded-lg lg:-mr-6 ${money[i].cls} ${i === 0 ? 'lg:rounded-l-lg' : ''} ${i === 3 ? 'lg:mr-0! lg:rounded-r-lg' : ''}`}>
                  <span className="flex items-center gap-2">{(i === 1 || i === 2) && <Icon name="lock" className="size-4" />}{i === 3 && <Icon name="check" className="size-4" />}{money[i].where}</span>
                </div>
                <h3 className="mt-4 text-xl font-bold">{i + 1}. {title}</h3>
                <p className="mt-1.5 text-slate-600">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
  );
  const calc = (
      <section className="bg-brand-100">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">{t('Calcula tu precio', 'Work out your price')}</h2>
          <p className="mb-8 mt-3 max-w-2xl text-lg text-slate-700">{t('Es el mismo cálculo que usamos al reservar. No hay que cotizar por WhatsApp.', 'It’s the same calculation we use when you book. No haggling over WhatsApp.')}</p>
          <PriceCalculator />
        </div>
      </section>
  );
  const audiences = (
      <section className="bg-white">
        <div className="mx-auto grid max-w-6xl gap-14 px-4 py-20 sm:px-6 md:grid-cols-2">
          {([[t('Para anfitriones', 'For hosts'), forHosts], [t('Para tu hogar u oficina', 'For your home or office'), forHomes]] as const).map(([title, items]) => (
            <div key={title}>
              <h2 className="text-3xl font-bold tracking-tight">{title}</h2>
              <ul className="mt-5 divide-y divide-slate-200 text-slate-700">
                {items.map((x) => <li key={x} className="flex gap-3 py-3.5"><Icon name="check" className="mt-0.5 size-5 stroke-[2.6] text-brand-500" />{x}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </section>
  );
  const cleaners = (
      <section className="bg-brand-600 text-white">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">{t('¿Trabajas limpiando? Aquí sales de tu casa con el pago asegurado.', 'Do you clean for a living? Here you leave home with your pay secured.')}</h2>
            <p className="mt-6 max-w-md text-lg text-brand-100">
              {t('En el depto del ejemplo, el servicio vale', 'For the example apartment, the service costs')} {formatCLP(example.service)} {t('y tú recibes', 'and you get')} <b className="text-hero">{formatCLP(example.cleanerPay)}</b>.
            </p>
            <Link href="/ingresar?registro=1&rol=cleaner" className="btn-hero mt-8 px-6 py-3.5 text-base">{t('Quiero trabajar limpiando', 'I want to work as a cleaner')}</Link>
          </div>
          <ul className="divide-y divide-white/20 text-lg">
            {forCleaners.map((x) => <li key={x} className="flex gap-3 py-4 first:pt-0"><Icon name="check" className="mt-1 size-5 stroke-[2.6] text-hero" />{x}</li>)}
          </ul>
        </div>
      </section>
  );
  const faq = (
      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.6fr]">
        <h2 className="text-4xl font-bold tracking-tight">{t('Preguntas frecuentes', 'FAQ')}</h2>
        <div className="divide-y divide-slate-300 border-y border-slate-300">
          {faqs.map(([q, a]) => (
            <details key={q} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">{q}<Icon name="plus" className="size-5 transition-transform group-open:rotate-45" /></summary>
              <p className="max-w-[65ch] pb-5 leading-relaxed text-slate-600">{a}</p>
            </details>
          ))}
        </div>
      </section>
  );
  const heroB = (
    <section className="bg-hero">
      <div className="mx-auto max-w-6xl px-4 pb-14 pt-5 sm:px-6 lg:pb-20">
        {nav()}
        <div className="grid items-end gap-x-12 gap-y-6 pb-10 pt-12 lg:grid-cols-[1.45fr_1fr]">
          <h1 className="text-5xl leading-[1.04] sm:text-6xl lg:text-7xl">{t('Que el próximo huésped no note que hubo otro.', 'So the next guest never knows there was a last one.')}</h1>
          <div>
            <p className="text-lg leading-relaxed">{t('Limpiadores verificados para tu Airbnb, tu hogar o tu oficina en Santiago. Ves las fotos del antes y el después, y recién ahí se libera el pago.', 'Verified cleaners for your Airbnb, home or office in Santiago. You see the before and after photos, and only then is the payment released.')}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/ingresar?registro=1&rol=client" className="btn-primary px-6 py-3.5 text-base">{t('Reservar una limpieza', 'Book a cleaning')}</Link>
              <Link href="/ingresar?registro=1&rol=cleaner" className="btn border-ink/25 bg-transparent px-6 py-3.5 text-base hover:bg-hero-200">{t('Quiero trabajar limpiando', 'I want to work as a cleaner')}</Link>
            </div>
          </div>
        </div>
        <BeforeAfter />
        <p className="mt-4">{t('Desliza para limpiar la pieza. Un depto de 1 dormitorio y 55 m² cuesta', 'Slide to clean the room. A 55 m², 1-bedroom apartment costs')} <b>{formatCLP(example.total)}</b>.</p>
      </div>
    </section>
  );
  const heroC = (
    <section className="bg-brand-900 text-white">
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-5 sm:px-6 lg:pb-20">
        {nav(true)}
        <h1 className="pt-12 text-[2.6rem] font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-6xl lg:text-7xl"><span className="block">{t('Sale un huésped a las\u00a011.', 'One guest leaves at\u00a011.')}</span> <span className="block text-hero">{t('A las 3 entra otro.', 'The next arrives at\u00a03.')}</span></h1>
        <div className="mb-12 mt-6 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <p className="max-w-xl text-lg leading-relaxed text-brand-100">{t('Naki se encarga de lo que pasa entremedio: limpiador verificado, checklist por ambiente, fotos y un pago que se libera solo cuando apruebas. También para hogares y oficinas en Santiago.', 'Naki takes care of what happens in between: a verified cleaner, a room-by-room checklist, photos, and a payment released only when you approve. Also for homes and offices in Santiago.')}</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/ingresar?registro=1&rol=client" className="btn-hero px-6 py-3.5 text-base">{t('Reservar una limpieza', 'Book a cleaning')}</Link>
            <Link href="/ingresar?registro=1&rol=cleaner" className="btn border-white/35 bg-transparent px-6 py-3.5 text-base text-white hover:border-white hover:bg-white/10">{t('Quiero trabajar limpiando', 'I want to work as a cleaner')}</Link>
          </div>
        </div>
        <TurnoverClock />
      </div>
    </section>
  );
  const heroD = (
    <section className="bg-hero">
      <div className="mx-auto max-w-6xl px-4 pb-14 pt-5 sm:px-6 lg:pb-20">
        {nav()}
        <div className="pt-12 lg:pt-16"><PriceSentence /></div>
      </div>
    </section>
  );
  const layout = {
    a: <>{heroA}{steps_}{calc}{audiences}{cleaners}{faq}</>,
    b: <>{heroB}{audiences}{steps_}{calc}{cleaners}{faq}</>,
    c: <>{heroC}{steps_}{audiences}{calc}{cleaners}{faq}</>,
    d: <>{heroD}{steps_}{audiences}{cleaners}{faq}</>,
  }[design];
  return (
    <main>
      {layout}

      <footer className="bg-brand-900 text-brand-100">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-4 px-4 py-10 text-sm sm:px-6">
          <Logo dark />
          <span>© {new Date().getFullYear()} Naki SpA {t('(en formación)', '(being incorporated)')}</span>
          <span className="flex-1" />
          <a className="hover:text-white hover:underline" href="https://instagram.com/nakichile" target="_blank" rel="noopener noreferrer">@nakichile</a>
          <Link className="hover:text-white hover:underline" href="/terminos">{t('Términos', 'Terms')}</Link>
          <Link className="hover:text-white hover:underline" href="/privacidad">{t('Privacidad', 'Privacy')}</Link>
        </div>
      </footer>
    </main>
  );
}
