export const TZ = 'America/Santiago';

/** Convert a wall-clock date/time in Chile to a UTC Date (handles DST). */
export function chileToUtc(date: string, time: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) throw new Error('Fecha u hora inválida');
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  // offset of Santiago at that instant (iterate twice to settle across DST boundaries)
  let ts = guess;
  for (let i = 0; i < 2; i++) ts = guess - tzOffsetMs(new Date(ts));
  return new Date(ts);
}

function tzOffsetMs(at: Date): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

export function formatChile(d: Date | string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, locale = 'es-CL') {
  return new Date(d).toLocaleString(locale, { timeZone: TZ, ...(locale.startsWith('en') && (opts.hour || opts.minute) ? { hourCycle: 'h23' as const } : {}), ...opts });
}

/** Calendar date (YYYY-MM-DD) and hour of an instant, in Chile. */
export function chileParts(at: Date): { date: string; hour: number } {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(at);
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', hour: '2-digit' }).format(at));
  return { date, hour };
}

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Same-day payout promise: money released before the cutoff hour (Chile) is
 * transferred that same day (by 23:59); later releases by noon the next day.
 * Chilean bank transfers (TEF) are instant every day, so weekends count.
 */
export function payoutDueAt(releasedAt: Date | string, cutoffHour: number): Date {
  const { date, hour } = chileParts(new Date(releasedAt));
  return hour < cutoffHour ? chileToUtc(date, '23:59') : chileToUtc(addDays(date, 1), '12:00');
}

/** "hoy antes de las 23:59" / "mañana antes de las 12:00", relative to `now`. */
export function payoutPromise(due: Date, now: Date, lang: 'es' | 'en' = 'es'): string {
  const d = chileParts(due).date;
  const today = chileParts(now).date;
  const en = lang === 'en';
  const locale = en ? 'en-US' : 'es-CL';
  const when = d === today ? (en ? 'today' : 'hoy') : d === addDays(today, 1) ? (en ? 'tomorrow' : 'mañana') : formatChile(due, { weekday: 'long', day: 'numeric', month: 'short' }, locale);
  return `${when} ${en ? 'before' : 'antes de las'} ${formatChile(due, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, locale)}`;
}
