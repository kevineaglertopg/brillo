import { describe, expect, it } from 'vitest';
import { CONTACT_PLACEHOLDER as X, maskContacts } from '../contact-mask';
import { CONDUCT_RULES, CONDUCT_VERSION, conductAccepted } from '../conduct';

describe('maskContacts', () => {
  it.each([
    ['llámame al +56 9 8765 4321 mañana', `llámame al ${X} mañana`],
    ['mi número 987654321', `mi número ${X}`],
    ['wsp 9-8765-4321', `wsp ${X}`],
    ['(9) 8765 4321', X],
    ['escríbeme a marta.lopez@gmail.com', `escríbeme a ${X}`],
    ['marta (at) gmail . com', X],
    ['https://wa.me/56987654321', X],
    ['sígueme en instagram.com/marta_limpia', `sígueme en ${X}`],
  ])('hides %s', (input, expected) => {
    const r = maskContacts(input);
    expect(r.text.trim()).toBe(expected);
    expect(r.masked).toBe(true);
  });

  it.each([
    'Llego a las 11:00, la llave está en conserjería',
    'Son $45.000 por el turno',
    'El 12-01-2027 no puedo',
    'Depto 1204, torre B',
    'Pagué 1.250.000 en total',
  ])('keeps %s', (input) => {
    expect(maskContacts(input)).toEqual({ text: input, masked: false });
  });
});

describe('conduct code', () => {
  it('is versioned and accepted only for the current version', () => {
    expect(CONDUCT_RULES.length).toBeGreaterThanOrEqual(6);
    expect(conductAccepted(CONDUCT_VERSION)).toBe(true);
    expect(conductAccepted('2020-01-v0')).toBe(false);
    expect(conductAccepted(null)).toBe(false);
  });
});
