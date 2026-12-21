import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { deviceOf, insertEvent, isBot, referrerHost } from '@/lib/analytics';
import { CLIENT_EVENTS, CONSENT_COOKIE, VISITOR_COOKIE, VISITOR_MAX_AGE, parseConsent } from '@/lib/consent';
import { currentUserId } from '@/lib/auth';
import { getSql } from '@/lib/db/postgres';

const Body = z.object({
  name: z.enum(CLIENT_EVENTS),
  path: z.string().max(300).default('/'),
  referrer: z.string().max(500).nullish(),
  utm: z.object({ source: z.string().max(80).nullish(), medium: z.string().max(80).nullish(), campaign: z.string().max(80).nullish() }).nullish(),
});

/**
 * First-party metrics beacon. Stores an event only if the visitor accepted
 * metric cookies; consent_denied is counted without any identifier so we can
 * report the acceptance rate.
 */
export async function POST(req: NextRequest) {
  const none = new NextResponse(null, { status: 204 });
  const ua = req.headers.get('user-agent');
  if (isBot(ua)) return none;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return none;
  const e = parsed.data;
  const sql = getSql();
  try {
    if (e.name === 'consent_denied') {
      await insertEvent(sql, { name: e.name, path: e.path });
      none.cookies.delete(VISITOR_COOKIE); // withdrawing consent also forgets the visitor id
      return none;
    }
    if (!parseConsent(req.cookies.get(CONSENT_COOKIE)?.value)?.analytics) return none;
    let vid = req.cookies.get(VISITOR_COOKIE)?.value;
    const fresh = !vid || !/^[0-9a-f-]{36}$/i.test(vid);
    if (fresh) vid = randomUUID();
    const userId = await currentUserId().catch(() => null);
    await insertEvent(sql, {
      name: e.name,
      path: e.path,
      referrer: referrerHost(e.referrer, req.headers.get('host')),
      utm: e.utm ?? undefined,
      device: deviceOf(ua),
      userId,
      visitorId: vid,
    });
    if (fresh) none.cookies.set(VISITOR_COOKIE, vid!, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: VISITOR_MAX_AGE });
  } catch (err) {
    console.error('metrics', err);
  }
  return none;
}
