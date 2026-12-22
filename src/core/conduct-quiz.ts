/**
 * Five practical cases a cleaner answers before accepting the code of conduct.
 * The point is not to fail people but to make sure the rules were read and
 * understood: each wrong answer shows why, and they can try again.
 */

export interface QuizQuestion {
  id: string;
  es: { q: string; options: string[]; why: string };
  en: { q: string; options: string[]; why: string };
  /** index of the right option */
  answer: number;
}

export const CONDUCT_QUIZ: QuizQuestion[] = [
  {
    id: 'money',
    es: {
      q: 'Encuentras $20.000 en el suelo del dormitorio. ¿Qué haces?',
      options: ['Lo guardo para entregarlo al final', 'Lo dejo visible en un mueble, le saco una foto y aviso por el chat', 'Lo dejo donde estaba sin decir nada'],
      why: 'Nunca te guardes nada del cliente, ni por un rato. Dejarlo visible y avisar te protege si después hay dudas.',
    },
    en: {
      q: 'You find $20,000 on the bedroom floor. What do you do?',
      options: ['I keep it to hand it over at the end', 'I leave it visible on a piece of furniture, take a photo and tell the client in the chat', 'I leave it where it was and say nothing'],
      why: 'Never keep anything that belongs to the client, not even for a while. Leaving it visible and telling them protects you if there are doubts later.',
    },
    answer: 1,
  },
  {
    id: 'broken',
    es: {
      q: 'Se te cae un jarrón y se quiebra. ¿Qué haces?',
      options: ['Le saco una foto y lo reporto al tiro desde la reserva', 'Si no se ve caro, lo boto y no digo nada', 'Espero a ver si el cliente se da cuenta'],
      why: 'Un accidente reportado a tiempo no te cuesta nada: Naki se encarga con el cliente. Esconderlo sí es una falta grave.',
    },
    en: {
      q: 'You drop a vase and it breaks. What do you do?',
      options: ['I take a photo and report it right away from the booking', "If it doesn't look expensive, I throw it away and say nothing", 'I wait to see if the client notices'],
      why: 'An accident reported in time costs you nothing: Naki handles it with the client. Hiding it is a serious breach.',
    },
    answer: 0,
  },
  {
    id: 'stranger',
    es: {
      q: 'Llega alguien y dice que el dueño lo mandó a buscar algo. ¿Qué haces?',
      options: ['Lo dejo entrar si sabe el nombre del dueño', 'Lo dejo entrar si se ve confiable', 'No lo dejo entrar y le escribo al cliente por el chat'],
      why: 'No dejes entrar a nadie. Si el cliente lo autoriza, que quede escrito en el chat.',
    },
    en: {
      q: 'Someone arrives and says the owner sent them to pick something up. What do you do?',
      options: ["I let them in if they know the owner's name", 'I let them in if they look trustworthy', "I don't let them in and I write to the client in the chat"],
      why: 'Do not let anyone in. If the client authorizes it, it must be written in the chat.',
    },
    answer: 2,
  },
  {
    id: 'offline',
    es: {
      q: 'El cliente te ofrece pagarte por fuera de la app la próxima vez. ¿Qué haces?',
      options: ['Acepto y le doy mi teléfono', 'Le digo que prefiero seguir por Naki', 'Acepto solo si me paga más'],
      why: 'Fuera de Naki pierdes el pago asegurado y el respaldo de Soporte si hay un reclamo.',
    },
    en: {
      q: 'The client offers to pay you outside the app next time. What do you do?',
      options: ['I accept and give them my phone number', 'I tell them I prefer to keep using Naki', 'I accept only if they pay me more'],
      why: 'Outside Naki you lose the secured payment and Support’s backing if there is a claim.',
    },
    answer: 1,
  },
  {
    id: 'drawer',
    es: {
      q: 'Un cajón del velador está abierto y lleno de joyas. ¿Qué haces?',
      options: ['No lo toco y limpio alrededor', 'Lo ordeno para que quede mejor', 'Lo cierro y guardo las joyas que estaban afuera'],
      why: 'Limpia solo lo del checklist. No abras, ordenes ni muevas objetos de valor.',
    },
    en: {
      q: 'A nightstand drawer is open and full of jewelry. What do you do?',
      options: ["I don't touch it and clean around it", 'I tidy it so it looks better', 'I close it and put away the jewelry that was outside'],
      why: 'Clean only what is on the checklist. Do not open, tidy or move valuables.',
    },
    answer: 0,
  },
];

/** Ids of the questions answered wrong (empty when all are right). */
export function gradeQuiz(answers: Record<string, string | number | null | undefined>): string[] {
  return CONDUCT_QUIZ.filter((q) => Number(answers[q.id]) !== q.answer || answers[q.id] === '' || answers[q.id] == null).map((q) => q.id);
}
