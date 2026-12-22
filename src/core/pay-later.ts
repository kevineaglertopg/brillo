import type { PlatformSettings } from './settings';

const H = 3_600_000;

/** Too early to hold the money: the cleaning can stay scheduled and is paid closer to the date. */
export function isPayLater(startsAt: Date | string, now: Date, s: Pick<PlatformSettings, 'authorizeDaysBefore'>): boolean {
  return new Date(startsAt).getTime() - now.getTime() > s.authorizeDaysBefore * 24 * H;
}

/** When the payment of a scheduled cleaning is requested, and when the cleaning is released if it is still unpaid. */
export function payLaterDates(startsAt: Date | string, s: Pick<PlatformSettings, 'authorizeDaysBefore' | 'payDeadlineHours'>) {
  const t = new Date(startsAt).getTime();
  return { payFrom: new Date(t - s.authorizeDaysBefore * 24 * H), payBy: new Date(t - s.payDeadlineHours * H) };
}
