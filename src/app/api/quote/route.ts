import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { EXTRAS, extrasFor, quote } from '@/core';
import { currentUserId } from '@/lib/auth';
import { getSql } from '@/lib/db/postgres';
import { asUser } from '@/lib/db/sql';
import { isKnownCleaner, loadSettings } from '@/lib/services/bookings';
import { chileToUtc } from '@/lib/services/time';

const Q = z.object({
  propertyId: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  type: z.enum(['turnover', 'deep']),
  extras: z.array(z.enum(Object.keys(EXTRAS) as [keyof typeof EXTRAS])).default([]),
  equipmentBy: z.enum(['client', 'cleaner']).optional(),
  mode: z.enum(['market', 'direct', 'byoc']).default('market'),
  /** the cleaner chosen for a direct request: sets which fee applies */
  cleanerId: z.string().uuid().optional(),
});

/** Live price preview for the booking form (same pricing code the server charges with). */
export async function POST(req: NextRequest) {
  const uid = await currentUserId();
  if (!uid) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const parsed = Q.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });
  const i = parsed.data;
  try {
    const r = await asUser(getSql(), uid, async (tx) => {
      const [p] = await tx.query<{ sqm: number; beds: number; baths: number; equipment_by: 'client' | 'cleaner'; usage: 'short_rental' | 'home' | 'office' }>(
        'select sqm, beds, baths, equipment_by, usage from public.properties where id = $1 and owner_id = $2', [i.propertyId, uid]);
      if (!p) return null;
      const settings = await loadSettings(tx);
      const knownCleaner = i.mode === 'direct' && !!i.cleanerId && (await isKnownCleaner(tx, uid, i.cleanerId, settings));
      return quote({ property: p, type: i.type, extras: i.extras.filter((k) => extrasFor(p.usage).includes(k)), equipmentBy: i.equipmentBy ?? p.equipment_by, mode: i.mode, recurrence: 'none', startsAt: chileToUtc(i.date, i.time), now: new Date(), knownCleaner }, settings);
    });
    if (!r) return NextResponse.json({ error: 'Propiedad no encontrada' }, { status: 404 });
    return NextResponse.json(r);
  } catch {
    return NextResponse.json({ error: 'No se pudo calcular' }, { status: 400 });
  }
}
