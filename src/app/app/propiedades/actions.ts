'use server';

import { z } from 'zod';
import { requireMe } from '@/lib/auth';
import { getSql } from '@/lib/db/postgres';
import { asUser } from '@/lib/db/sql';
import { act, deps } from '@/lib/server';
import { cancelPlan, requestPlan } from '@/lib/services/plans';

const Property = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(120),
  comuna: z.string().trim().min(2).max(60),
  kind: z.enum(['Departamento', 'Casa', 'Loft', 'Estudio', 'Oficina']),
  sqm: z.coerce.number().int().min(10).max(2000),
  beds: z.coerce.number().int().min(0).max(20),
  baths: z.coerce.number().int().min(0).max(20),
  address: z.string().trim().min(5).max(300),
  instructions: z.string().trim().max(2000).default(''),
  notes: z.string().trim().max(2000).default(''),
  equipmentBy: z.enum(['client', 'cleaner']),
  usage: z.enum(['short_rental', 'home', 'office']).default('short_rental'),
});

/** Properties are written with the user's identity: RLS guarantees ownership. */
export async function savePropertyAction(formData: FormData) {
  const me = await requireMe('client');
  await act(async () => {
    const raw = Object.fromEntries(formData);
    if (!raw.id) delete raw.id;
    const p = Property.parse(raw);
    await asUser(getSql(), me.id, async (tx) => {
      let id = p.id;
      if (id) {
        const r = await tx.query(
          `update public.properties set name=$2, comuna=$3, kind=$4, sqm=$5, beds=$6, baths=$7, notes=$8, equipment_by=$9, usage=$10 where id=$1 returning id`,
          [id, p.name, p.comuna, p.kind, p.sqm, p.beds, p.baths, p.notes, p.equipmentBy, p.usage]);
        if (!r.length) throw new Error('not found');
      } else {
        [{ id }] = await tx.query<{ id: string }>(
          `insert into public.properties (owner_id, name, comuna, kind, sqm, beds, baths, notes, equipment_by, usage) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
          [me.id, p.name, p.comuna, p.kind, p.sqm, p.beds, p.baths, p.notes, p.equipmentBy, p.usage]);
      }
      await tx.query(
        `insert into public.property_access (property_id, address, instructions) values ($1,$2,$3)
         on conflict (property_id) do update set address = excluded.address, instructions = excluded.instructions`,
        [id, p.address, p.instructions]);
    });
  }, '/app/propiedades', 'Propiedad guardada');
}

export async function archivePropertyAction(formData: FormData) {
  const me = await requireMe('client');
  await act(
    () => asUser(getSql(), me.id, (tx) => tx.query('update public.properties set archived = true where id = $1', [String(formData.get('id'))])),
    '/app/propiedades',
    'Propiedad archivada',
  );
}

export async function requestPlanAction(formData: FormData) {
  const me = await requireMe('client');
  await act(() => requestPlan(deps(), me.id, String(formData.get('propertyId') ?? '')), '/app/propiedades', 'Plan solicitado: transfiere el monto con el código del plan y lo activamos');
}

export async function cancelPlanAction(formData: FormData) {
  const me = await requireMe('client');
  await act(() => cancelPlan(deps(), me.id, String(formData.get('planId') ?? '')), '/app/propiedades', 'Listo: el plan no se renovará');
}
