import { randomUUID } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { DomainError } from '@/core';
import { currentUserId } from '@/lib/auth';
import { asService } from '@/lib/db/sql';
import { deps } from '@/lib/server';
import { addPhoto } from '@/lib/services/bookings';
import { ALLOWED_TYPES, MAX_BYTES, putPhoto } from '@/lib/storage';

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic' };

/** Upload one evidence photo. The server picks the storage path; permissions are checked by addPhoto. */
export async function POST(req: NextRequest) {
  const uid = await currentUserId();
  if (!uid) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  const bookingId = String(form?.get('bookingId') ?? '');
  const kind = String(form?.get('kind') ?? '') as 'before' | 'after' | 'issue';
  if (!(file instanceof File) || !/^[0-9a-f-]{36}$/i.test(bookingId) || !['before', 'after', 'issue'].includes(kind))
    return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });
  if (!ALLOWED_TYPES.includes(file.type)) return NextResponse.json({ error: 'Formato no permitido (usa JPG, PNG, WEBP o HEIC)' }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'La foto supera 8 MB' }, { status: 400 });

  const path = `${bookingId}/${kind}-${randomUUID()}.${EXT[file.type]}`;
  try {
    await addPhotoCheck(uid, bookingId, kind, path, file);
    return NextResponse.json({ ok: true });
  } catch (e) {
    const msg = e instanceof DomainError ? e.message : 'No se pudo subir la foto';
    if (!(e instanceof DomainError)) console.error(e);
    return NextResponse.json({ error: msg }, { status: e instanceof DomainError ? 403 : 500 });
  }
}

async function addPhotoCheck(uid: string, bookingId: string, kind: 'before' | 'after' | 'issue', path: string, file: File) {
  const d = deps();
  await addPhoto(d, uid, bookingId, kind, path); // permission check + record
  try {
    await putPhoto(path, await file.arrayBuffer(), file.type);
  } catch (e) {
    await asService(d.sql, (tx) => tx.query('delete from public.booking_photos where storage_path = $1', [path]));
    throw e;
  }
}
