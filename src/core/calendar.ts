/**
 * Airbnb calendar links (iCal): find the guest checkouts and how they changed since
 * the last read. Pure functions, no I/O. The file also carries the reservation link
 * and the last digits of the guest's phone; they are never read out of here.
 */
export interface Checkout {
  uid: string;
  /** YYYY-MM-DD */
  date: string;
  /** another guest arrives that same day */
  sameDay: boolean;
}

/** Airbnb domains a calendar link may point to. The server fetches these links, so the list is explicit. */
const AIRBNB_DOMAINS = ['com', 'cl', 'com.ar', 'com.br', 'com.co', 'com.pe', 'mx', 'es', 'ca', 'co.uk', 'com.au', 'de', 'fr', 'it', 'pt'].map((d) => `airbnb.${d}`);

/** The link as we store it, or null if it is not an Airbnb calendar link. */
export function airbnbCalendarUrl(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  const domain = AIRBNB_DOMAINS.find((d) => host === d || host.endsWith(`.${d}`));
  if (u.protocol !== 'https:' || !domain || u.port || u.username || u.password) return null;
  if (!/^\/calendar\/ical\/[\w-]+\.ics$/.test(u.pathname)) return null;
  u.hash = '';
  return u.toString();
}

const isoDate = (v: string | undefined): string | null => {
  const m = v?.match(/^(\d{4})(\d{2})(\d{2})/);
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(date) ? date : null;
};

/**
 * Checkouts of guest reservations. Dates the host blocked ("Airbnb (Not available)")
 * are ignored. Throws if the text is not a complete calendar, so that a broken
 * download is never mistaken for "every reservation was cancelled".
 */
export function parseCheckouts(ics: string): Checkout[] {
  const text = ics.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '');
  if (!/^BEGIN:VCALENDAR\s*$/m.test(text) || !/^END:VCALENDAR\s*$/m.test(text)) throw new Error('invalid_calendar');
  const stays = new Map<string, { start: string; end: string }>();
  for (const [, body] of text.matchAll(/^BEGIN:VEVENT\s*\n([\s\S]*?)^END:VEVENT\s*$/gm)) {
    const f: Record<string, string> = {};
    for (const line of body.split('\n')) {
      const m = line.match(/^(UID|DTSTART|DTEND|SUMMARY)(?:;[^:]*)?:(.*)$/i);
      if (m) f[m[1].toUpperCase()] = m[2].trim();
    }
    const start = isoDate(f.DTSTART);
    const end = isoDate(f.DTEND);
    if (!f.UID || !start || !end || end <= start) continue;
    if (!/\breserved\b/i.test(f.SUMMARY ?? '')) continue;
    stays.set(f.UID.slice(0, 300), { start, end });
  }
  const arrivals = new Set([...stays.values()].map((s) => s.start));
  return [...stays].map(([uid, s]) => ({ uid, date: s.end, sameDay: arrivals.has(s.end) })).sort((a, b) => a.date.localeCompare(b.date));
}

export type TurnoverStatus = 'suggested' | 'skipped' | 'booked' | 'gone';
export interface KnownTurnover {
  uid: string;
  date: string;
  sameDay: boolean;
  status: TurnoverStatus;
}

export interface CalendarDiff {
  added: Checkout[];
  /** same reservation, new checkout date */
  moved: (Checkout & { from: string })[];
  /** a guest now arrives (or no longer arrives) the day this one leaves */
  sameDayChanged: Checkout[];
  /** the reservation is back after having disappeared */
  returned: Checkout[];
  /** no longer in the calendar: the guest cancelled */
  gone: KnownTurnover[];
}

/** Compare the calendar with what we knew. Past checkouts are history: Airbnb drops them from the file. */
export function diffCheckouts(known: KnownTurnover[], current: Checkout[], today: string): CalendarDiff {
  const out: CalendarDiff = { added: [], moved: [], sameDayChanged: [], returned: [], gone: [] };
  const byUid = new Map(known.map((k) => [k.uid, k]));
  for (const c of current) {
    if (c.date < today) continue;
    const k = byUid.get(c.uid);
    if (!k) out.added.push(c);
    else if (k.status === 'gone') out.returned.push(c);
    else if (k.date !== c.date) out.moved.push({ ...c, from: k.date });
    else if (k.sameDay !== c.sameDay) out.sameDayChanged.push(c);
  }
  const seen = new Set(current.map((c) => c.uid));
  out.gone = known.filter((k) => k.status !== 'gone' && k.date >= today && !seen.has(k.uid));
  return out;
}
