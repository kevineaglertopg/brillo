import { describe, expect, it } from 'vitest';
import { airbnbCalendarUrl, diffCheckouts, parseCheckouts, type KnownTurnover } from '..';

const event = (uid: string, start: string, end: string, summary = 'Reserved') =>
  ['BEGIN:VEVENT', `DTEND;VALUE=DATE:${end}`, `DTSTART;VALUE=DATE:${start}`, `UID:${uid}`, 'DESCRIPTION:Reservation URL: https://www.airbnb.com/hosting/reservations/details/HMAAA', ' BBB\\nPhone Number (Last 4 Digits): 1234', `SUMMARY:${summary}`, 'END:VEVENT'].join('\r\n');
const cal = (...events: string[]) => ['BEGIN:VCALENDAR', 'PRODID:-//Airbnb Inc//Hosting Calendar 1.0//EN', 'VERSION:2.0', ...events, 'END:VCALENDAR', ''].join('\r\n');

describe('airbnbCalendarUrl', () => {
  it('accepts Airbnb calendar links', () => {
    for (const u of ['https://www.airbnb.com/calendar/ical/123.ics?s=abc', 'https://www.airbnb.cl/calendar/ical/123.ics?t=abc&locale=es', 'https://es.airbnb.com/calendar/ical/9.ics', 'https://airbnb.co.uk/calendar/ical/9.ics'])
      expect(airbnbCalendarUrl(` ${u} `), u).toBe(u);
  });
  it('rejects everything else', () => {
    for (const u of ['', 'hola', 'http://www.airbnb.com/calendar/ical/1.ics', 'https://airbnb.com.evil.io/calendar/ical/1.ics', 'https://evilairbnb.com/calendar/ical/1.ics', 'https://www.airbnb.com:8443/calendar/ical/1.ics', 'https://a:b@www.airbnb.com/calendar/ical/1.ics', 'https://www.airbnb.com/rooms/1', 'https://www.airbnb.com/calendar/ical/../../x.ics', 'https://169.254.169.254/calendar/ical/1.ics', 'https://www.airbnb.com@evil.io/calendar/ical/1.ics', 'webcal://www.airbnb.com/calendar/ical/1.ics'])
      expect(airbnbCalendarUrl(u), u).toBeNull();
  });
});

describe('parseCheckouts', () => {
  it('returns reservations only, with same-day arrivals', () => {
    const r = parseCheckouts(cal(event('b@x', '20270110', '20270112'), event('a@x', '20270105', '20270110'), event('block', '20270112', '20270115', 'Airbnb (Not available)')));
    expect(r).toEqual([
      { uid: 'a@x', date: '2027-01-10', sameDay: true },
      // a blocked date is not an arrival
      { uid: 'b@x', date: '2027-01-12', sameDay: false },
    ]);
  });
  it('joins folded lines and accepts plain line breaks', () => {
    expect(parseCheckouts(cal(event('long-\r\n uid', '20270105', '20270110')).replaceAll('\r\n', '\n'))[0].uid).toBe('long-uid');
  });
  it('skips events it cannot trust', () => {
    expect(parseCheckouts(cal(event('a', '20270231', '20270305'), event('b', '20270110', '20270110'), event('', '20270101', '20270102')))).toEqual([]);
  });
  it('an empty calendar is valid; a cut or different file is not', () => {
    expect(parseCheckouts(cal())).toEqual([]);
    for (const bad of ['', '<html>login</html>', cal(event('a', '20270105', '20270110')).replace('END:VCALENDAR', '')]) expect(() => parseCheckouts(bad)).toThrow();
  });
});

describe('diffCheckouts', () => {
  const known = (uid: string, date: string, status: KnownTurnover['status'] = 'suggested', sameDay = false): KnownTurnover => ({ uid, date, status, sameDay });
  const today = '2027-01-05';
  it('classifies every kind of change', () => {
    const d = diffCheckouts(
      [known('same', '2027-01-10'), known('moved', '2027-01-10', 'booked'), known('arrival', '2027-01-12'), known('back', '2027-01-20', 'gone'), known('cancelled', '2027-01-15'), known('past', '2027-01-04'), known('stillgone', '2027-01-15', 'gone')],
      [{ uid: 'same', date: '2027-01-10', sameDay: false }, { uid: 'moved', date: '2027-01-11', sameDay: false }, { uid: 'arrival', date: '2027-01-12', sameDay: true }, { uid: 'back', date: '2027-01-20', sameDay: false }, { uid: 'new', date: '2027-01-05', sameDay: false }, { uid: 'old', date: '2027-01-02', sameDay: false }],
      today,
    );
    expect(d.added.map((x) => x.uid)).toEqual(['new']);
    expect(d.moved).toEqual([{ uid: 'moved', date: '2027-01-11', sameDay: false, from: '2027-01-10' }]);
    expect(d.sameDayChanged.map((x) => x.uid)).toEqual(['arrival']);
    expect(d.returned.map((x) => x.uid)).toEqual(['back']);
    expect(d.gone.map((x) => x.uid)).toEqual(['cancelled']);
  });
});
