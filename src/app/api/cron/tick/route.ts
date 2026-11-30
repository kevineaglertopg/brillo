import { NextResponse, type NextRequest } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { deps } from '@/lib/server';
import { systemTick } from '@/lib/services/bookings';

/**
 * Scheduled every 5 minutes (vercel.json). Auto-releases payments whose review
 * window ended, escalates stale disputes, expires unpaid bookings and retries
 * pending payment operations.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret)))
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  const result = await systemTick(deps());
  return NextResponse.json(result);
}
