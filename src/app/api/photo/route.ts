import { NextResponse, type NextRequest } from 'next/server';
import { currentUserId } from '@/lib/auth';
import { getSql } from '@/lib/db/postgres';
import { asUser } from '@/lib/db/sql';
import { readDbPhoto } from '@/lib/storage';

/** Serves photos stored in Postgres. Access follows booking_photos RLS (participants and staff only). */
export async function GET(req: NextRequest) {
  const uid = await currentUserId();
  const path = req.nextUrl.searchParams.get('path') ?? '';
  if (!uid || !path) return new NextResponse('No autorizado', { status: 401 });
  const allowed = await asUser(getSql(), uid, (tx) => tx.query('select 1 from public.booking_photos where storage_path = $1', [path]));
  if (!allowed.length) return new NextResponse('No autorizado', { status: 403 });
  const photo = await readDbPhoto(path);
  if (!photo) return new NextResponse('No encontrada', { status: 404 });
  return new NextResponse(new Uint8Array(photo.data), {
    headers: {
      'Content-Type': photo.content_type,
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=600',
    },
  });
}
