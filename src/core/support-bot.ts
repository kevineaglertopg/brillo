/**
 * Automatic support replies. Fixed answers built from the live business rules, so they can't
 * make up a policy. Anything about damage, theft, safety, legal threats or a complaint goes to a
 * person: the bot never decides a claim and never mentions insurance (there is none).
 */
import { formatCLP } from './pricing';
import type { PlatformSettings } from './settings';

export interface SupportContext {
  role: 'client' | 'cleaner';
  lang: 'es' | 'en';
  settings: PlatformSettings;
  /** cleaner: released money that has not been transferred yet */
  pendingPayout?: number;
  hasAccount?: boolean;
  /** next booking, already formatted */
  next?: { code: string; when: string; status: string } | null;
  /** areas where a property can be added */
  areas?: readonly string[];
}

/** Topics where someone is waiting at a door or may be in danger: the person on call is told at once. */
export const URGENT_TOPICS: readonly string[] = ['safety', 'access', 'no_show'];

export interface SupportReply {
  topic: string;
  /** true: a person must take it from here */
  escalate: boolean;
  text: string;
}

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const DANGER = /\b(acos\w*|amenaz\w*|agre[ds]\w*|golpe\w*|violen\w*|emergencia|peligro\w*|miedo|harass\w*|threat\w*|assault\w*|unsafe|danger\w*|emergency)\b/;
/** Someone who can't come because of a family emergency needs a replacement, not the police. */
const CANT_GO = /\b(emergencia (familiar|medica|de salud)|family emergency|medical emergency|no (puedo|podre|voy a poder) (ir|llegar|asistir)|no alcanzo a llegar|me enferme|estoy enferm[oa]|can'?t (make it|come|go)|(i am|i'?m) (sick|ill))\b/;
const PERSON: [string, RegExp][] = [
  ['access', /\b(no (me |nos )?(abren?|contestan?|responden?)|no (puedo|podemos) entrar(?! a (mi|la) (cuenta|app))|no hay nadie|(llave|codigo|clave)s? no (funciona|sirve|abre|esta)\w*|(nobody|no one) (opens|answers|is (here|home|there))|can'?t get in|(key|code) (doesn'?t|does not|isn'?t) work\w*)\b/],
  ['no_show', /\b(no (ha |han )?(llego|llegado|llega) (nadie|el limpiador|la limpiadora|mi limpiador\w*)|((limpiador|limpiadora|persona|nadie) (no |todavia no |aun no )?(ha )?(llego|llega|llegado))|cleaner (hasn'?t|has not|didn'?t|never) (arrived?|come|came|show\w*))\b/],
  ['theft_damage', /\b(rob(o|a|an|aron|ado|ada|ados|adas)|hurt(o|aron|ado)|ladron\w*|desaparec\w*|perdi(o|eron|do|da)|lost|(me )?faltan? (un|una|mi|mis|el|la|los|las|unos|unas|dinero|plata|cosas|joyas)\b(?! (foto|fotos|pago|tarea|paso|propiedad|reserva))|dan(o|os|ado|ada|aron|e)|romp\w*|rot[oa]s?|quebr\w*|stole\w*|theft|missing|damage\w*|broke\w*|seguro|insurance)\b/],
  ['legal', /\b(abogad\w*|demand\w*|sernac|denunci\w*|tribunal\w*|fraude|estafa\w*|lawyer|sue|scam|fraud)\b/],
  ['complaint', /\b(reclam\w*|queja\w*|pesim\w*|horrible|no aparecio|mal hech\w*|complain\w*|terrible|awful)\b/],
  ['money_problem', /(cobr\w* (dos veces|doble|de mas)|doble cobro|no me (han |ha |a )?(llegado|pagado|pagaron|llega|llego|devuelto|devolvieron)|aun no me (pagan|devuelven)|charged twice|double charge|(haven'?t|have not|not) (been )?(paid|refunded|received))/],
  ['account', /\b((borrar|eliminar|cerrar) (mi cuenta|mis datos)|delete my (account|data)|hackea\w*|hacked)\b/],
  ['wants_person', /(^\s*(persona|person)\s*[.!]*\s*$|\b(hablar|contactar|comunic\w*|escrib\w*|llam\w*|talk|speak|chat|contact) .*\b(persona|humano|ejecutiv\w*|alguien|soporte|human|person|someone|agent|support)\b|\b(ejecutivo|ejecutiva|humano|real person|human)\b)/],
];

type Answer = (c: SupportContext) => string;
const pick = (es: Answer, en: Answer): Answer => (c) => (c.lang === 'en' ? en(c) : es(c));
const pct = (n: number) => `${Math.round(n * 100)}%`;
const list = (xs: readonly string[] = [], and: string) => (xs.length ? `${xs.slice(0, -1).join(', ')} ${and} ${xs.at(-1)}` : '…');

/** The first match wins: specific topics before general ones. `role` limits who it is for. */
const TOPICS: { key: string; role?: SupportContext['role']; re: RegExp; answer: Answer }[] = [
  {
    key: 'bank_account', role: 'cleaner', re: /\b(cuenta (bancaria|rut|vista|corriente)|datos bancarios|cuentarut|cambi\w* (mi |de )?cuenta|bank (account|details))\b/,
    answer: pick(
      () => 'Tus datos bancarios se guardan en Mi perfil, en "Cuenta para tus pagos". La cuenta debe estar a tu nombre y con tu RUT. Si la cambias, revisamos el primer pago antes de enviarlo.',
      () => 'Your bank details are in My profile, under "Account for your payouts". The account must be in your name and RUT. If you change it, we check the first payout before sending it.',
    ),
  },
  {
    key: 'add_property', role: 'client', re: /\b((agreg\w*|anad\w*|registr\w*|crear|sumar|subir|add|register) .*(propiedad\w*|departamento\w*|depto\w*|casa|oficina|propert\w*|apartment|house|office|place))\b/,
    answer: pick(
      () => 'Entra a Propiedades y completa "Agregar propiedad": dirección, comuna, metros, dormitorios y baños. Con eso calculamos el precio de cada limpieza.',
      () => 'Go to Properties and fill in "Add property": address, area, square metres, bedrooms and bathrooms. We use that to work out the price of each cleaning.',
    ),
  },
  {
    key: 'areas', role: 'client', re: /\b((limpian|llegan|atienden|trabajan|cubren|estan|hay limpiador\w*) en|que comunas|en que (comunas|zonas|sectores)|(which|what) areas|do you (cover|clean in|work in))\b/,
    answer: pick(
      (c) => `Puedes agregar propiedades en ${list(c.areas, 'y')}. Si tu comuna no está, súmate a la lista de espera en la portada y te avisamos.`,
      (c) => `You can add properties in ${list(c.areas, 'and')}. If your area isn't there, join the waitlist on the home page and we'll let you know.`,
    ),
  },
  {
    key: 'areas', role: 'cleaner', re: /\b((otra|otras|mas|cambi\w*|agreg\w*|que) (de )?(comuna|comunas|zona|zonas)|(other|more|another|change) areas?)\b/,
    answer: pick(
      () => 'En Mi perfil, en "Comunas donde trabajas", marcas dónde quieres recibir trabajos. Solo te ofrecemos los de esas comunas.',
      () => 'In My profile, under the areas where you work, you choose where you want to get jobs. We only offer you jobs in those areas.',
    ),
  },
  {
    key: 'supplies', re: /\b(productos?|equipo|aspiradora|implementos|materiales|insumos|supplies|products|equipment|vacuum)\b/,
    answer: (c) => c.role === 'cleaner'
      ? c.lang === 'en'
        ? 'The host chooses when booking whether you bring the equipment and products or they are at the property. When you bring them, the price is higher. If you are not sure for a job, ask in its messages.'
        : 'El anfitrión elige al reservar si llevas tú el equipo y los productos o si están en la propiedad. Cuando los llevas tú, el precio es mayor. Si tienes dudas de un trabajo, pregunta en sus mensajes.'
      : c.lang === 'en'
        ? `You choose when booking: the cleaner brings the equipment and products (+${pct(c.settings.cleanerEquipmentPct)}), or they use what is at the property.`
        : `Lo eliges al reservar: el limpiador lleva el equipo y los productos (+${pct(c.settings.cleanerEquipmentPct)}) o usa los que hay en la propiedad.`,
  },
  {
    key: 'same_cleaner', role: 'client', re: /\b(mism[oa] (limpiador\w*|persona)|limpiador\w* (fij[oa]|favorit[oa]|de siempre)|elegir (al |a la |el |la |a mi |un )?limpiador\w*|mi propi[oa] limpiador\w*|same (cleaner|person)|choose (my|a|the) cleaner|(my )?own cleaner)\b/,
    answer: pick(
      (c) => `Sí. Al reservar, en "¿Quién limpia?", elige "Uno en particular" y le pedimos la limpieza primero a esa persona. Si ya tienes tu propio limpiador, elige "Mi propio limpiador": la tarifa baja a ${pct(c.settings.byocFeePct)}, pero Naki no cubre daños en esas limpiezas.`,
      (c) => `Yes. When booking, under "Who cleans?", pick "A specific one" and we ask that person first. If you already have your own cleaner, pick "My own cleaner": the fee drops to ${pct(c.settings.byocFeePct)}, but Naki doesn't cover damage in those cleanings.`,
    ),
  },
  {
    key: 'included', role: 'client', re: /\b(que (incluye|incluyen|limpian|hacen)|incluid[oa]s?|checklist|what.*(include|clean)\w*|included)\b/,
    answer: pick(
      () => 'Cada limpieza sigue un checklist por ambiente: cocina, baños, dormitorios y living. Al terminar ves las fotos del resultado. Lo adicional, como el interior del horno, se agrega como extra al reservar.',
      () => 'Every cleaning follows a room-by-room checklist: kitchen, bathrooms, bedrooms and living room. When it is done you see photos of the result. Anything more, such as the inside of the oven, is added as an extra when you book.',
    ),
  },
  {
    key: 'trust', role: 'client', re: /\b(limpiador\w* .*(verificad\w*|confiable\w*|antecedentes|segur[oa]s)|quienes son|(are|is) .*cleaners? .*(verified|vetted|trust\w*|checked)|who are the cleaners)\b/,
    answer: pick(
      () => 'Sí. Antes de aceptar trabajos, cada limpiador verifica su identidad, el registro de inhabilidades y dos referencias, y acepta el código de conducta. El certificado de antecedentes es opcional: quien lo mostró lleva una insignia.',
      () => 'Yes. Before taking jobs, every cleaner has their ID, the barred-persons registry and two references checked, and accepts the code of conduct. The background certificate is optional: whoever showed it has a badge.',
    ),
  },
  {
    key: 'approve', role: 'client', re: /\b(aprueb\w*|aprobar|approv\w*)\b/,
    answer: pick(
      (c) => `Cuando el limpiador termine, abre la reserva, mira las fotos y toca "Aprobar y liberar pago". Tienes ${c.settings.reviewHours} h: si no haces nada, el pago se libera solo.`,
      (c) => `When the cleaner finishes, open the booking, look at the photos and tap "Approve and release payment". You have ${c.settings.reviewHours} h: if you do nothing, the payment is released on its own.`,
    ),
  },
  {
    key: 'approve', role: 'cleaner', re: /\b(no (me )?(aprueba|ha aprobado|aprobaron|responde)|falta que apruebe|(hasn'?t|has not|didn'?t|won'?t) approve\w*)\b/,
    answer: pick(
      (c) => `No te preocupes: si el cliente no responde, tu pago se libera solo a las ${c.settings.reviewHours} h de enviar el trabajo.`,
      (c) => `Don't worry: if the client doesn't respond, your pay is released on its own ${c.settings.reviewHours} h after you submit the work.`,
    ),
  },
  {
    key: 'card_declined', role: 'client', re: /\b(rechaz\w* .*(tarjeta|pago)|(tarjeta|pago) .*rechaz\w*|(card|payment) .*(declin|reject|fail)\w*)\b/,
    answer: pick(
      (c) => `Abre la reserva e intenta con otra tarjeta: el botón de pago sigue ahí hasta ${c.settings.payDeadlineHours} h antes de la limpieza. Suele ser el cupo o un bloqueo del banco para compras por internet. Si sigue fallando, escribe "persona".`,
      (c) => `Open the booking and try another card: the pay button stays there until ${c.settings.payDeadlineHours} h before the cleaning. It is usually the card limit or your bank blocking online purchases. If it keeps failing, write "person".`,
    ),
  },
  {
    key: 'accept_job', role: 'cleaner', re: /\b((como|donde) .*(acept\w*|tom\w*|encuentr\w*|consig\w*|veo) .*(trabajo\w*|turno\w*|limpieza\w*)|(how|where) .*(accept|get|find|take) .*(jobs?|work))\b/,
    answer: pick(
      () => 'En Trabajos ves los disponibles en tus comunas, con el pago de cada uno. Toca Aceptar y queda en tu Agenda. Para aceptar necesitas tu cuenta verificada y el código de conducta aceptado.',
      () => 'Under Jobs you see what is available in your areas and what each one pays. Tap Accept and it goes to your Schedule. To accept you need a verified account and the code of conduct accepted.',
    ),
  },
  {
    key: 'address', role: 'cleaner', re: /\b(direccion|donde (es|queda)|address|where is (it|the (job|place|property)))\b/,
    answer: pick(
      () => 'Abre el trabajo en tu Agenda: la dirección y las instrucciones para entrar aparecen ahí desde 48 h antes. Si no las ves y falta poco para empezar, escribe "persona".',
      () => 'Open the job in your Schedule: the address and how to get in appear there from 48 h before. If you can\'t see them and it is about to start, write "person".',
    ),
  },
  {
    key: 'level', role: 'cleaner', re: /\b(nivel\w*|plata u oro|level\w*|silver|gold)\b/,
    answer: pick(
      (c) => `${c.settings.loyaltyTiers.slice(1).map((l) => `${l.label}: desde ${l.minJobs} trabajos${l.minReliabilityPct ? `, ${l.minReliabilityPct}% de cumplimiento` : ''}${l.minRating ? ` y ${String(l.minRating).replace('.', ',')} de calificación` : ''}; comisión ${pct(l.commissionPct)}`).join('. ')}. En Mi perfil ves lo que te falta.`,
      (c) => `${c.settings.loyaltyTiers.slice(1).map((l) => `${l.key === 'plata' ? 'Silver' : l.key === 'oro' ? 'Gold' : l.label}: from ${l.minJobs} jobs${l.minReliabilityPct ? `, ${l.minReliabilityPct}% reliability` : ''}${l.minRating ? ` and a ${l.minRating} rating` : ''}; ${pct(l.commissionPct)} commission`).join('. ')}. My profile shows what you still need.`,
    ),
  },
  {
    key: 'payout', role: 'cleaner', re: /\b(pag\w*|plata|dinero|transfer\w*|deposit\w*|sueldo|paid|pay\w*|money)\b/,
    answer: pick(
      (c) => `${c.pendingPayout ? `Tienes ${formatCLP(c.pendingPayout)} por recibir. ` : 'Ahora no tienes pagos pendientes. '}Tu pago se libera cuando el cliente aprueba la limpieza o a las ${c.settings.reviewHours} h de enviarla. Lo que se libera antes de las ${c.settings.payoutCutoffHour}:00 se transfiere el mismo día; lo demás, al día siguiente antes de las 12:00.${c.hasAccount ? '' : ' Todavía no registras tu cuenta: hazlo en Mi perfil para poder pagarte.'}`,
      (c) => `${c.pendingPayout ? `You have ${formatCLP(c.pendingPayout)} on the way. ` : 'You have no pending payouts right now. '}Your pay is released when the client approves the cleaning, or ${c.settings.reviewHours} h after you submit it. Money released before ${c.settings.payoutCutoffHour}:00 is transferred the same day; the rest, the next day before 12:00.${c.hasAccount ? '' : " You haven't added your account yet: do it in My profile so we can pay you."}`,
    ),
  },
  {
    key: 'refund', role: 'client', re: /\b((qued\w*|esta) (\w+ )?(mal|suci[oa])|mal limpi\w*|dirty|not clean|(bad|poor) cleaning|reembols\w*|devol\w*|devuelv\w*|refund\w*|money back)\b/,
    answer: pick(
      (c) => `Si algo no quedó bien, abre la reserva y toca "Reportar un problema" dentro de las ${c.settings.reviewHours} h siguientes a la limpieza. Tu pago sigue retenido mientras se revisa. Si cancelas ${c.settings.freeCancelHours} h antes o más, no pagas nada.`,
      (c) => `If something wasn't right, open the booking and report a problem within ${c.settings.reviewHours} h of the cleaning. Your payment stays on hold while it is reviewed. If you cancel ${c.settings.freeCancelHours} h ahead or more, you pay nothing.`,
    ),
  },
  {
    key: 'cancel', re: /\b(cancel\w*|anul\w*|cambiar (la )?(fecha|hora)|reagend\w*|reschedul\w*|change the (date|time))\b/,
    answer: (c) => c.role === 'cleaner'
      ? c.lang === 'en'
        ? `Open the job and tap "I can't make it". With ${c.settings.freeCancelHours} h notice or more there are no consequences; with less, it lowers your reliability score. If it was an emergency, write "person" here and Support can review it.`
        : `Abre el trabajo y toca "No puedo ir". Con ${c.settings.freeCancelHours} h o más de aviso no pasa nada; con menos, baja tu índice de cumplimiento. Si fue una emergencia, escribe "persona" y Soporte puede revisarlo.`
      : c.lang === 'en'
        ? `Open the booking and tap Cancel. It is free up to ${c.settings.freeCancelHours} h before the start. With less notice and a confirmed cleaner, ${pct(c.settings.lateCancelPct)} is charged. To change the date, cancel and book again.`
        : `Abre la reserva y toca Cancelar. Es gratis hasta ${c.settings.freeCancelHours} h antes del inicio. Con menos aviso y un limpiador confirmado, se cobra el ${pct(c.settings.lateCancelPct)}. Para cambiar la fecha, cancela y reserva de nuevo.`,
  },
  {
    key: 'replacement', role: 'client', re: /\b(reemplaz\w*|cancelo (el|la|mi) limpiador\w*|sin limpiador\w*|replacement|no cleaner)\b/,
    answer: pick(
      () => 'Si tu limpiador cancela, buscamos otro de inmediato: primero les avisamos a quienes ya limpiaron para ti. Si nadie toma el turno, te devolvemos el 100%.',
      () => "If your cleaner cancels, we look for another right away, starting with people who have cleaned for you before. If nobody takes the job, you get 100% back.",
    ),
  },
  {
    key: 'receipt', re: /\b(boleta\w*|factura\w*|receipt\w*|invoice\w*)\b/,
    answer: (c) => c.role === 'cleaner'
      ? c.lang === 'en'
        ? "Naki issues a document for its commission. Your own receipt for the cleaning is yours to issue; if you have doubts about your taxes, ask an accountant."
        : 'Naki emite un documento por su comisión. La boleta por tu trabajo la emites tú; si tienes dudas sobre tus impuestos, consulta a un contador.'
      : c.lang === 'en'
        ? 'Naki issues a receipt for its service fee once the cleaning is closed. If you need an invoice with your company details, write "person" and Support will help.'
        : 'Naki emite una boleta por su tarifa de servicio cuando se cierra la limpieza. Si necesitas factura con los datos de tu empresa, escribe "persona" y Soporte te ayuda.',
  },
  {
    key: 'price', re: /\b(preci\w*|tarifa\w*|comision\w*|cuanto (cuesta|sale|vale|cobran|gano)|price\w*|fees?|commission|how much|cost)\b/,
    answer: (c) => c.role === 'cleaner'
      ? c.lang === 'en'
        ? `The amount you see on each job is what you get. Naki's commission is ${pct(c.settings.cleanerCommissionPct)} and goes down as you complete jobs. Your level is in My profile.`
        : `El monto que ves en cada trabajo es lo que recibes. La comisión de Naki es ${pct(c.settings.cleanerCommissionPct)} y baja a medida que completas trabajos. Tu nivel está en Mi perfil.`
      : c.lang === 'en'
        ? `You see the full price before booking. Naki's fee is ${pct(c.settings.newPairFeePct)} for your first ${c.settings.newPairJobs} cleanings with each cleaner and ${pct(c.settings.clientFeePct)} after that, with a minimum of ${formatCLP(c.settings.minFeeClp)}. With your own cleaner it is ${pct(c.settings.byocFeePct)}.`
        : `Ves el precio completo antes de reservar. La tarifa de Naki es ${pct(c.settings.newPairFeePct)} en tus ${c.settings.newPairJobs} primeras limpiezas con cada limpiador y ${pct(c.settings.clientFeePct)} después, con un mínimo de ${formatCLP(c.settings.minFeeClp)}. Con tu propio limpiador es ${pct(c.settings.byocFeePct)}.`,
  },
  {
    key: 'payment', role: 'client', re: /\b(pag\w*|tarjeta\w*|cobr\w*|cobran|retenid\w*|pay\w*|card|charge\w*|hold)\b/,
    answer: pick(
      (c) => `Pagas con tarjeta desde ${c.settings.authorizeDaysBefore} días antes de la limpieza. El dinero queda retenido y se cobra cuando apruebas el trabajo, o ${c.settings.reviewHours} h después si no reportas nada. Si no pagas hasta ${c.settings.payDeadlineHours} h antes, la fecha se libera sin costo.`,
      (c) => `You pay by card from ${c.settings.authorizeDaysBefore} days before the cleaning. The money is held and charged when you approve the work, or ${c.settings.reviewHours} h later if you report nothing. If you haven't paid ${c.settings.payDeadlineHours} h before, the date is released at no cost.`,
    ),
  },
  {
    key: 'verification', role: 'cleaner', re: /\b(verific\w*|cedula|antecedentes|aprob\w*|verif\w*|background|id card)\b/,
    answer: pick(
      () => 'Los pasos que te faltan están en Mi perfil, en Verificación. El certificado de antecedentes es opcional. Una persona de Naki revisa cada cuenta antes de aprobarla.',
      () => 'The steps you still need are in My profile, under Verification. The background certificate is optional. A person at Naki checks every account before approving it.',
    ),
  },
  {
    key: 'calendar', role: 'client', re: /\b(calendario|airbnb|sincroniz\w*|calendar|sync)\b/,
    answer: pick(
      () => 'En Propiedades puedes conectar el calendario de Airbnb. Cada salida de huésped aparece como una limpieza sugerida, y tú decides cuáles programar.',
      () => 'In Properties you can connect your Airbnb calendar. Each guest checkout shows up as a suggested cleaning, and you choose which ones to schedule.',
    ),
  },
  {
    key: 'booking_status', re: /(^\s*(mi|my) (reserva|limpieza|turno|trabajo|booking|cleaning|job)[\s?.]*$|\b(proxim\w*|cuando (es|viene|llega|toca)|a que hora|estado de|quien es mi limpiador\w*|who is my cleaner|next (booking|cleaning|job)|when is|status)\b)/,
    answer: pick(
      (c) => c.next ? `Lo próximo que tienes es ${c.next.code}, ${c.next.when}. Estado: ${c.next.status}.` : 'No tienes nada programado por ahora.',
      (c) => c.next ? `Your next one is ${c.next.code}, ${c.next.when}. Status: ${c.next.status}.` : "You don't have anything scheduled right now.",
    ),
  },
  {
    key: 'greeting', re: /^\s*((ok|ya|listo|perfecto|genial|great|perfect)[\s,]*)?(hola|ok|listo|perfecto|genial|great|perfect|muchas gracias|buenas|buenos dias|buenas tardes|buenas noches|gracias|hi|hello|hey|thanks|thank you)[\s!.,]*$/,
    answer: pick(
      () => '¡Hola! Cuéntame qué necesitas: pagos, cancelaciones, precios o tu próxima limpieza. Si prefieres hablar con alguien, escribe "persona".',
      () => 'Hi! Tell me what you need: payments, cancellations, prices or your next cleaning. If you would rather talk to someone, write "person".',
    ),
  },
];

export function supportReply(message: string, c: SupportContext): SupportReply {
  const m = plain(message);
  const en = c.lang === 'en';
  if (c.role === 'cleaner' && CANT_GO.test(m))
    return {
      topic: 'cant_go', escalate: false,
      text: en
        ? `Open the job and tap "I can't make it" as soon as you can: we start looking for a replacement right away. With less than ${c.settings.freeCancelHours} h notice it lowers your reliability score. If it was an emergency, write "person" and Support can excuse it.`
        : `Abre el trabajo y toca "No puedo ir" lo antes posible: buscamos reemplazo de inmediato. Con menos de ${c.settings.freeCancelHours} h de aviso baja tu índice de cumplimiento. Si fue una emergencia, escribe "persona" y Soporte puede justificarlo.`,
    };
  if (DANGER.test(m))
    return {
      topic: 'safety', escalate: true,
      text: en
        ? 'Your safety comes first. If you are in danger now, leave the place and call Carabineros on 133. I have passed this to a person at Naki as urgent.'
        : 'Tu seguridad es lo primero. Si estás en peligro ahora, sal del lugar y llama a Carabineros al 133. Ya le pasé esto a una persona de Naki como urgente.',
    };
  const hard = PERSON.find(([, re]) => re.test(m));
  if (hard)
    return {
      topic: hard[0], escalate: true,
      text: hard[0] === 'theft_damage'
        ? en
          ? "A person at Naki will look at this. If it happened in a cleaning, also report it from the booking with photos, so there is a record. I can't decide claims."
          : 'Esto lo va a ver una persona de Naki. Si pasó en una limpieza, repórtalo también desde la reserva con fotos, para que quede el registro. Yo no puedo decidir reclamos.'
        : hard[0] === 'access' || hard[0] === 'no_show'
          ? en
            ? 'I have passed this to a person at Naki as urgent. Meanwhile, write in the messages of the booking: the other person gets a notification.'
            : 'Ya le pasé esto a una persona de Naki como urgente. Mientras tanto, escribe en los mensajes de la reserva: a la otra persona le llega una notificación.'
        : en
          ? 'I passed this to a person at Naki. They will reply here and you will get a notification.'
          : 'Le pasé esto a una persona de Naki. Te va a responder aquí y te llegará una notificación.',
    };
  const topic = TOPICS.find((t) => (!t.role || t.role === c.role) && t.re.test(m));
  if (topic) return { topic: topic.key, escalate: false, text: topic.answer(c) };
  return {
    topic: 'unknown', escalate: true,
    text: en
      ? "I don't have a sure answer for that, so I passed it to a person at Naki. They will reply here."
      : 'No tengo una respuesta segura para eso, así que se lo pasé a una persona de Naki. Te va a responder aquí.',
  };
}
