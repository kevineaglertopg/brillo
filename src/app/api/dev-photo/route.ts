import { NextResponse, type NextRequest } from 'next/server';
import { currentUserId, devAuth } from '@/lib/auth';
import { getSql } from '@/lib/db/postgres';
import { asUser } from '@/lib/db/sql';
import { readLocalPhoto } from '@/lib/storage';

const TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', svg: 'image/svg+xml' };

/** Local-development photo server. Same permission rule as production (RLS on booking_photos). */
export async function GET(req: NextRequest) {
  if (!devAuth()) return new NextResponse('Not found', { status: 404 });
  const uid = await currentUserId();
  const path = req.nextUrl.searchParams.get('path') ?? '';
  if (!uid || !path) return new NextResponse('No autorizado', { status: 401 });
  const rows = await asUser(getSql(), uid, (tx) => tx.query('select 1 from public.booking_photos where storage_path = $1', [path]));
  if (!rows.length) return new NextResponse('No autorizado', { status: 403 });
  const data = await readLocalPhoto(path);
  return new NextResponse(new Uint8Array(data), {
    headers: {
      'Content-Type': TYPES[path.split('.').pop() ?? ''] ?? 'application/octet-stream',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
      'Cache-Control': 'private, max-age=600',
    },
  });
}
