import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { getSql } from '@/lib/db/postgres';
import { seedDemo } from '@/lib/demo-seed';

/** Loads the demo data once (public demo only, secret required, no-op if data exists). */
export async function GET(req: NextRequest) {
  const secret = process.env.DEMO_SEED_SECRET ?? '';
  const given = req.nextUrl.searchParams.get('secret') ?? '';
  if (process.env.PUBLIC_DEMO !== 'true' || !secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret)))
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  try {
    return NextResponse.json(await seedDemo(getSql()));
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
