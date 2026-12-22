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
}

export interface SupportReply {
  topic: string;
  /** true: a person must take it from here */
  escalate: boolean;
  text: string;
}

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const DANGER = /\b(acos\w*|amenaz\w*|agre[ds]\w*|golpe\w*|violen\w*|emergencia|peligro\w*|miedo|harass\w*|threat\w*|assault\w*|unsafe|danger\w*|emergency)\b/;
const PERSON: [string, RegExp][] = [
  ['theft_damage', /\b(rob[oaó]\w*|hurt[oó]\w*|ladron\w*|desaparec\w*|me falta\w*|falta (un|una|mi|el|la|dinero|plata)\b|dan(o|os|ado|ada|aron|e)|romp\w*|rot[oa]s?|quebr\w*|stole\w*|theft|missing|damage\w*|broke\w*|seguro|insurance)\b/],
  ['legal', /\b(abogad\w*|demand\w*|sernac|denunci\w*|tribunal\w*|fraude|estafa\w*|lawyer|sue|scam|fraud)\b/],
  ['complaint', /\b(reclam\w*|queja\w*|pesim\w*|horrible|no llego|nunca llego|no aparecio|mal hech\w*|complain\w*|terrible|awful|no.?show|never (came|showed))\b/],
  ['money_problem', /(cobr\w* (dos veces|doble|de mas)|doble cobro|no me (han |ha |a )?(llegado|pagado|pagaron|llega|llego|devuelto|devolvieron)|aun no me (pagan|devuelven)|charged twice|double charge|(haven'?t|have not|not) (been )?(paid|refunded|received))/],
  ['account', /\b((borrar|eliminar|cerrar) (mi cuenta|mis datos)|delete my (account|data)|hackea\w*|hacked)\b/],
  ['wants_person', /\b(persona|humano|ejecutiv\w*|alguien|human|person|someone|agent)\b/],
];

type Answer = (c: SupportContext) => string;
const pick = (es: Answer, en: Answer): Answer => (c) => (c.lang === 'en' ? en(c) : es(c));
const pct = (n: number) => `${Math.round(n * 100)}%`;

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
    key: 'payout', role: 'cleaner', re: /\b(pag\w*|plata|dinero|transfer\w*|deposit\w*|sueldo|paid|pay\w*|money)\b/,
    answer: pick(
      (c) => `${c.pendingPayout ? `Tienes ${formatCLP(c.pendingPayout)} por recibir. ` : 'Ahora no tienes pagos pendientes. '}Tu pago se libera cuando el cliente aprueba la limpieza o a las ${c.settings.reviewHours} h de enviarla. Lo que se libera antes de las ${c.settings.payoutCutoffHour}:00 se transfiere el mismo día; lo demás, al día siguiente antes de las 12:00.${c.hasAccount ? '' : ' Todavía no registras tu cuenta: hazlo en Mi perfil para poder pagarte.'}`,
      (c) => `${c.pendingPayout ? `You have ${formatCLP(c.pendingPayout)} on the way. ` : 'You have no pending payouts right now. '}Your pay is released when the client approves the cleaning, or ${c.settings.reviewHours} h after you submit it. Money released before ${c.settings.payoutCutoffHour}:00 is transferred the same day; the rest, the next day before 12:00.${c.hasAccount ? '' : " You haven't added your account yet: do it in My profile so we can pay you."}`,
    ),
  },
  {
    key: 'refund', role: 'client', re: /\b(reembols\w*|devol\w*|devuelv\w*|refund\w*|money back)\b/,
    answer: pick(
      (c) => `Si algo no quedó bien, abre la reserva y toca "Reportar un problema" dentro de las ${c.settings.reviewHours} h siguientes a la limpieza. Tu pago sigue retenido mientras se revisa. Si cancelas ${c.settings.freeCancelHours} h antes o más, no pagas nada.`,
      (c) => `If something wasn't right, open the booking and report a problem within ${c.settings.reviewHours} h of the cleaning. Your payment stays on hold while it is reviewed. If you cancel ${c.settings.freeCancelHours} h ahead or more, you pay nothing.`,
    ),
  },
  {
    key: 'cancel', re: /\b(cancel\w*|anul\w*|cambiar (la )?(fecha|hora)|reagend\w*|reschedul\w*|change the (date|time))\b/,
    answer: (c) => c.role === 'cleaner'
      ? c.lang === 'en'
        ? `Open the job and tap Cancel. With ${c.settings.freeCancelHours} h notice or more there are no consequences; with less, it lowers your reliability score. If it was an emergency, write "person" here and Support can review it.`
        : `Abre el trabajo y toca Cancelar. Con ${c.settings.freeCancelHours} h o más de aviso no pasa nada; con menos, baja tu índice de cumplimiento. Si fue una emergencia, escribe "persona" y Soporte puede revisarlo.`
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
    key: 'price', re: /\b(preci\w*|tarifa\w*|comision\w*|cuanto (cuesta|sale|vale|cobran)|price\w*|fees?|commission|how much|cost)\b/,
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
    key: 'booking_status', re: /\b(mi (reserva|limpieza|turno|trabajo)|proxim\w*|cuando (es|viene|llega|toca)|a que hora|estado|my (booking|cleaning|job)|next|when is|status)\b/,
    answer: pick(
      (c) => c.next ? `Lo próximo que tienes es ${c.next.code}, ${c.next.when}. Estado: ${c.next.status}.` : 'No tienes nada programado por ahora.',
      (c) => c.next ? `Your next one is ${c.next.code}, ${c.next.when}. Status: ${c.next.status}.` : "You don't have anything scheduled right now.",
    ),
  },
  {
    key: 'greeting', re: /^\s*(hola|buenas|buenos dias|buenas tardes|buenas noches|gracias|hi|hello|hey|thanks|thank you)[\s!.,]*$/,
    answer: pick(
      () => '¡Hola! Cuéntame qué necesitas: pagos, cancelaciones, precios o tu próxima limpieza. Si prefieres hablar con alguien, escribe "persona".',
      () => 'Hi! Tell me what you need: payments, cancellations, prices or your next cleaning. If you would rather talk to someone, write "person".',
    ),
  },
];

export function supportReply(message: string, c: SupportContext): SupportReply {
  const m = plain(message);
  const en = c.lang === 'en';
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
