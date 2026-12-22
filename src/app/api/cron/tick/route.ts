import { NextResponse, type NextRequest } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { deps } from '@/lib/server';
import { systemTick } from '@/lib/services/bookings';
import { isMissingTable } from '@/lib/db/sql';
import { automationTick } from '@/lib/services/automation';
import { syncDueCalendars } from '@/lib/services/calendars';
import { devAuth } from '@/lib/auth';

/**
 * Scheduled every 5 minutes (vercel.json). Auto-releases payments whose review
 * window ended, escalates stale disputes, expires unpaid bookings and retries
 * pending payment operations. Then reads the Airbnb calendars that are due and runs
 * the daily automation (transfers, replacements, receipts, alerts); a problem there
 * never affects the payment tasks.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret)))
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const result = await systemTick(deps());
  const calendars = await syncDueCalendars({ ...deps(), demoCalendar: devAuth() }).catch((e) => {
    if (!isMissingTable(e)) console.error('calendar sync', e);
    return null;
  });
  const automation = await automationTick(deps());
  return NextResponse.json({ ...result, calendars, automation });
}
