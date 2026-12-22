import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, buildChecklist, estimateDuration, formatCLP, isMinimumFee, quote, withKnownCleaner, withPrepay } from '..';

const now = new Date('2026-12-01T10:00:00Z');
const inDays = (d: number) => new Date(now.getTime() + d * 864e5);
const depto = { sqm: 55, beds: 1, baths: 1 };

describe('pricing', () => {
  it('estimates duration from the property size', () => {
    expect(estimateDuration(depto, 'turnover')).toBe(2.75);
    expect(estimateDuration(depto, 'deep')).toBe(4.75);
  });

  it('quotes a standard marketplace turnover', () => {
    const q = quote({ property: depto, type: 'turnover', extras: [], equipmentBy: 'client', mode: 'market', recurrence: 'none', startsAt: inDays(3), now });
    expect(q.service).toBe(20500); // 2.75h * 7500 = 20625 -> 20500
    expect(q.fee).toBe(3075); // 15%: the cleaner is not known yet
    expect(q.total).toBe(23575);
    expect(q.cleanerPay).toBe(18450); // 90%
    expect(q.commission + q.cleanerPay).toBe(q.service);
    expect(q.urgent).toBe(false);
  });

  it('adds extras, equipment surcharge and urgency', () => {
    const q = quote({ property: depto, type: 'turnover', extras: ['laundry', 'laundry', 'sheets'], equipmentBy: 'cleaner', mode: 'market', recurrence: 'none', startsAt: inDays(0.5), now });
    expect(q.extras).toBe(9000); // duplicates ignored
    expect(q.urgent).toBe(true);
    expect(q.urgency).toBeGreaterThan(0);
    expect(q.service % 500).toBe(0);
  });

  it('uses lower fees for recurring and BYOC bookings', () => {
    const base = { property: depto, type: 'turnover' as const, extras: [], equipmentBy: 'client' as const, startsAt: inDays(3), now };
    expect(quote({ ...base, mode: 'market', recurrence: 'weekly' }).feePct).toBe(0.08);
    const byoc = quote({ ...base, mode: 'byoc', recurrence: 'none' });
    expect(byoc.feePct).toBe(0.08);
    expect(byoc.cleanerPay).toBe(byoc.service);
  });

  describe('first cleanings with a new cleaner', () => {
    const big = { property: { sqm: 110, beds: 3, baths: 2 }, type: 'turnover' as const, extras: [], equipmentBy: 'client' as const, mode: 'direct' as const, recurrence: 'none' as const, startsAt: inDays(3), now };

    it('charges 15% at first and the regular 10% once the cleaner is known', () => {
      const first = quote(big);
      expect(first).toMatchObject({ feePct: 0.15, fee: Math.round(first.service * 0.15), newPair: { jobs: 3, feePct: 0.1 } });
      const later = quote({ ...big, knownCleaner: true });
      expect(later).toMatchObject({ feePct: 0.1, fee: Math.round(later.service * 0.1) });
      expect(later.newPair).toBeUndefined();
      expect(later.cleanerPay).toBe(first.cleanerPay); // the cleaner is paid the same
      expect(withKnownCleaner(first)).toEqual(later);
      expect(withKnownCleaner(later)).toBe(later);
    });

    it('never charges less than $2.500, except to hosts with their own cleaner', () => {
      const small = { ...big, property: { sqm: 20, beds: 0, baths: 1 } };
      const q = quote({ ...small, knownCleaner: true });
      expect(q.service * 0.1).toBeLessThan(2500);
      expect(q).toMatchObject({ fee: 2500, total: q.service + 2500 });
      expect(isMinimumFee(q)).toBe(true);
      expect(quote({ ...small, recurrence: 'weekly' }).fee).toBe(2500);
      const own = quote({ ...small, mode: 'byoc' });
      expect(own.fee).toBe(Math.round(own.service * DEFAULT_SETTINGS.byocFeePct));
      expect(own.fee).toBeLessThan(2500);
      expect(isMinimumFee(own)).toBe(false);
    });

    it('keeps the minimum and the regular rate when switching between prepay and card', () => {
      const first = quote(big);
      const prepaid = withPrepay(first, true);
      expect(prepaid.feePct).toBe(0.12);
      expect(withPrepay(prepaid, false).total).toBe(first.total);
      expect(withKnownCleaner(prepaid)).toMatchObject({ feePct: 0.07, listFeePct: 0.1, prepay: true });
      const small = quote({ ...big, property: { sqm: 20, beds: 0, baths: 1 }, knownCleaner: true });
      expect(withPrepay(small, true).fee).toBe(2500);
    });

    it('does not reprice bookings made before the change', () => {
      const old = { ...quote({ ...big, property: { sqm: 20, beds: 0, baths: 1 }, knownCleaner: true }), fee: 1500, total: 16500, service: 15000, minFee: undefined };
      expect(withPrepay(old, false).total).toBe(16500);
      expect(withKnownCleaner(old)).toBe(old);
    });
  });

  it('rejects absurd properties and unknown extras', () => {
    const base = { type: 'turnover' as const, extras: [], equipmentBy: 'client' as const, mode: 'market' as const, recurrence: 'none' as const, startsAt: inDays(3), now };
    expect(() => quote({ ...base, property: { sqm: 1, beds: 1, baths: 1 } })).toThrow();
    expect(() => quote({ ...base, property: depto, extras: ['pool' as never] })).toThrow();
  });

  it('formats CLP', () => {
    expect(formatCLP(22140)).toBe('$22.140');
    expect(formatCLP(-500)).toBe('−$500');
  });
});

describe('checklist', () => {
  it('builds one zone per room plus extras', () => {
    const list = buildChecklist({ sqm: 110, beds: 3, baths: 2 }, 'deep', ['fridge']);
    const zones = [...new Set(list.map((i) => i.zone))];
    expect(zones).toEqual(['Cocina', 'Baño 1', 'Baño 2', 'Dormitorio 1', 'Dormitorio 2', 'Dormitorio 3', 'Living', 'Extras']);
    expect(list.some((i) => i.label.includes('horno'))).toBe(true);
  });

  it('uses a home checklist without guest turnover tasks or rental-only extras', () => {
    const list = buildChecklist({ sqm: 80, beds: 2, baths: 1 }, 'turnover', ['restock', 'fridge'], 'home');
    const labels = list.map((i) => i.label);
    expect(labels).toContain('Hacer la cama y ordenar');
    expect(labels).not.toContain('Cambiar y hacer la cama');
    expect(labels).not.toContain('Reponer toallas y papel');
    expect(labels).not.toContain('Reposición de amenities');
    expect(labels).toContain('Limpieza de refrigerador');
  });

  it('uses an office checklist with meeting rooms and no home or rental extras', () => {
    const list = buildChecklist({ sqm: 150, beds: 2, baths: 2 }, 'turnover', ['sheets', 'restock', 'dishes'], 'office');
    const zones = [...new Set(list.map((i) => i.zone))];
    expect(zones).toEqual(['Puestos de trabajo', 'Sala 1', 'Sala 2', 'Cocina / comedor', 'Baño 1', 'Baño 2', 'Áreas comunes', 'Extras']);
    const labels = list.map((i) => i.label);
    expect(labels).toContain('Lavado de platos');
    expect(labels).not.toContain('Cambio de ropa de cama');
    expect(labels).not.toContain('Reposición de amenities');
  });
});
