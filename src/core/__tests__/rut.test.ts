import { expect, it } from 'vitest';
import { validRut } from '../../lib/rut';

it('validates Chilean RUT check digits', () => {
  expect(validRut('12345678-5')).toBe(true);
  expect(validRut('12.345.678-5')).toBe(true);
  expect(validRut('12345678-4')).toBe(false);
  expect(validRut('11111111-1')).toBe(true);
  expect(validRut('abc')).toBe(false);
});
