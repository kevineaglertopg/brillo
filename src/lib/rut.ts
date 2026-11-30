/** Validates a Chilean RUT (e.g. "12345678-5") using the módulo 11 check digit. */
export function validRut(rut: string): boolean {
  const m = /^(\d{7,8})-([\dkK])$/.exec(rut.replace(/\./g, '').trim());
  if (!m) return false;
  let sum = 0;
  let mul = 2;
  for (const d of m[1].split('').reverse()) {
    sum += Number(d) * mul;
    mul = mul === 7 ? 2 : mul + 1;
  }
  const dv = 11 - (sum % 11);
  const expected = dv === 11 ? '0' : dv === 10 ? 'K' : String(dv);
  return expected === m[2].toUpperCase();
}
