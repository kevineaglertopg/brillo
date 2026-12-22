import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS as S, isPayLater, payLaterDates } from '..';

const H = 3_600_000;
const now = new Date('2026-12-22T12:00:00Z');
const at = (h: number) => new Date(now.getTime() + h * H);

describe('pay later', () => {
  it('starts above the hold window', () => {
    expect(isPayLater(at(72), now, S)).toBe(false);
    expect(isPayLater(at(72.1), now, S)).toBe(true);
  });

  it('gives the payment window of a cleaning', () => {
    expect(payLaterDates(at(240), S)).toEqual({ payFrom: at(168), payBy: at(216) });
  });

  it('keeps the hold alive through the cleaning, the review and a negotiated claim (7 days)', () => {
    const cleaning = 6;
    expect(S.authorizeDaysBefore * 24 + cleaning + S.reviewHours + S.autoEscalateHours).toBeLessThan(7 * 24);
    expect(S.holdMaxDays).toBeLessThan(7);
    expect(S.payDeadlineHours).toBeLessThan(S.payReminderHours);
    expect(S.payReminderHours).toBeLessThan(S.authorizeDaysBefore * 24);
  });
});
