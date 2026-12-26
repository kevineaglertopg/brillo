import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, URGENT_TOPICS, alertLevel, chileanMobile, computeSettlement, maskAccount, nakiIncome, offerMinutes, quote, splitIva, supportReply, type SupportContext } from '..';

const price = quote({ property: { sqm: 55, beds: 1, baths: 1 }, type: 'turnover', extras: [], equipmentBy: 'client', mode: 'market', recurrence: 'none', startsAt: new Date(Date.now() + 90 * 3600e3), now: new Date() });

describe('receipts', () => {
  it('matches what Naki keeps for any refund', () => {
    for (let pct = 0; pct <= 100; pct++) {
      const s = computeSettlement({ price, bonus: 0 }, pct);
      const i = nakiIncome(price, s.refund);
      expect(Math.abs(i.clientFee + i.cleanerCommission - s.platformNet)).toBeLessThanOrEqual(1);
    }
    expect(nakiIncome(price, 0)).toEqual({ clientFee: price.fee, cleanerCommission: price.commission });
    expect(nakiIncome(price, price.total)).toEqual({ clientFee: 0, cleanerCommission: 0 });
  });
  it('splits IVA out of the price', () => expect(splitIva(11900)).toEqual({ net: 10000, iva: 1900, total: 11900 }));
});

describe('alerts and offers', () => {
  it('sends by WhatsApp only what loses someone a date or money', () => {
    expect(alertLevel('Último aviso: paga la limpieza R-1 antes del 22-12 o liberaremos la fecha.')).toBe('urgent');
    expect(alertLevel('Tu limpieza fue confirmada.')).toBe('normal');
    expect(alertLevel('El limpiador llegó y comenzó la limpieza.')).toBe('silent');
  });
  it('reads Chilean mobiles', () => {
    expect(chileanMobile('+56 9 5555 0001')).toBe('+56955550001');
    expect(chileanMobile('955550001')).toBe('+56955550001');
    expect(chileanMobile('22 345 6789')).toBeNull();
    expect(chileanMobile(null)).toBeNull();
  });
  it('gives less time the closer the job is', () => {
    expect([2, 5, 20, 48].map(offerMinutes)).toEqual([0, 15, 30, 60]);
    expect(maskAccount('12345678')).toBe('•••• 5678');
  });
});

describe('support bot', () => {
  const ctx = (o: Partial<SupportContext> = {}): SupportContext => ({ role: 'client', lang: 'es', settings: DEFAULT_SETTINGS, ...o });
  const topic = (m: string, o?: Partial<SupportContext>) => { const r = supportReply(m, ctx(o)); return `${r.topic}${r.escalate ? '!' : ''}`; };
  it('answers common questions from the live rules', () => {
    expect(topic('¿Hasta cuándo puedo cancelar gratis?')).toBe('cancel');
    expect(supportReply('¿Hasta cuándo puedo cancelar?', ctx({ settings: { ...DEFAULT_SETTINGS, freeCancelHours: 36 } })).text).toContain('36 h');
    expect(topic('¿Cuándo se cobra mi tarjeta?')).toBe('payment');
    expect(topic('¿Cuándo es mi próxima limpieza?')).toBe('booking_status');
    expect(topic('¿Cuánto cuesta?')).toBe('price');
    expect(topic('Quiero un reembolso')).toBe('refund');
    expect(topic('Hola!')).toBe('greeting');
    expect(topic('¿Cuándo me pagan?', { role: 'cleaner' })).toBe('payout');
    expect(topic('¿Dónde cambio mi cuenta bancaria?', { role: 'cleaner' })).toBe('bank_account');
    expect(topic('¿Qué pasa si cancelo un trabajo?', { role: 'cleaner' })).toBe('cancel');
    for (const q of ['Until when can I cancel for free?', 'When is my card charged?', 'When is my next cleaning?']) expect(supportReply(q, ctx({ lang: 'en' })).escalate).toBe(false);
    for (const q of ['When do I get paid?', 'What happens if I cancel a job?', 'Where do I change my bank account?']) expect(supportReply(q, ctx({ lang: 'en', role: 'cleaner' })).escalate).toBe(false);
  });
  it('answers everyday questions without a person', () => {
    const client: [string, string][] = [['¿Cómo agrego una propiedad?', 'add_property'], ['¿Limpian en Maipú?', 'areas'], ['¿Traen productos?', 'supplies'], ['¿Llevan robot aspiradora?', 'supplies'],
      ['¿Puedo pedir el mismo limpiador siempre?', 'same_cleaner'], ['¿Qué incluye la limpieza?', 'included'], ['¿Los limpiadores están verificados?', 'trust'], ['¿Cómo apruebo la limpieza?', 'approve'],
      ['Me rechazaron la tarjeta', 'card_declined'], ['Me falta pagar la limpieza del jueves', 'payment'], ['Mi limpieza quedó mal', 'refund'], ['ok gracias', 'greeting']];
    for (const [q, key] of client) expect([q, topic(q)]).toEqual([q, key]);
    const cleaner: [string, string][] = [['¿Cómo subo de nivel?', 'level'], ['No puedo ir mañana', 'cant_go'], ['Tengo una emergencia familiar', 'cant_go'], ['El cliente no aprueba', 'approve'],
      ['¿Cómo acepto un trabajo?', 'accept_job'], ['¿Dónde veo la dirección?', 'address'], ['¿Puedo trabajar en otra comuna?', 'areas'], ['¿Qué productos llevo?', 'supplies']];
    for (const [q, key] of cleaner) expect([q, topic(q, { role: 'cleaner' })]).toEqual([q, key]);
    expect(supportReply('¿Limpian en Ñuñoa?', ctx({ areas: ['Providencia', 'Ñuñoa'] })).text).toContain('Providencia y Ñuñoa');
  });
  it('sends someone waiting at a door to a person as urgent', () => {
    for (const q of ['No me abren la puerta', 'El código no funciona', "I can't get in"]) expect(topic(q, { role: 'cleaner' })).toBe('access!');
    for (const q of ['El limpiador no ha llegado', 'My cleaner has not arrived']) expect(topic(q)).toBe('no_show!');
    expect(URGENT_TOPICS).toEqual(expect.arrayContaining(['safety', 'access', 'no_show']));
    expect(topic('No puedo entrar a mi cuenta')).toBe('unknown!');
  });
  it('gives anything serious to a person', () => {
    expect(topic('Se perdieron mis llaves')).toBe('theft_damage!');
    expect(topic('Mi reserva tiene un error')).toBe('unknown!');
    expect(topic('Me robaron un reloj')).toBe('theft_damage!');
    expect(topic('Me falta un anillo')).toBe('theft_damage!');
    expect(topic('Se rompió el espejo, ¿lo cubre el seguro?')).toBe('theft_damage!');
    expect(topic('El anfitrión me acosó', { role: 'cleaner' })).toBe('safety!');
    expect(topic('Voy a ir al SERNAC')).toBe('legal!');
    expect(topic('Todavía no me han pagado', { role: 'cleaner' })).toBe('money_problem!');
    expect(topic('Me cobraron dos veces')).toBe('money_problem!');
    expect(topic('quiero hablar con una persona')).toBe('wants_person!');
    expect(topic('¿Tienen oficinas en Valdivia?')).toBe('unknown!');
  });
  it('never promises insurance or decides a claim', () => {
    for (const lang of ['es', 'en'] as const)
      for (const m of ['seguro insurance', 'daño damage', 'reembolso refund', 'robo stolen'])
        expect(supportReply(m, ctx({ lang })).text).not.toMatch(/\bseguro (cubre|paga)|insurance (covers|pays)|te devolveremos|we will refund/i);
  });
});
