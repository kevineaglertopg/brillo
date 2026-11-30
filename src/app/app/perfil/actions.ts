'use server';

import { z } from 'zod';
import { requireMe } from '@/lib/auth';
import { COMUNAS } from '@/lib/comunas';
import { getSql } from '@/lib/db/postgres';
import { asUser } from '@/lib/db/sql';
import { validRut } from '@/lib/rut';
import { act } from '@/lib/server';

const Profile = z.object({
  bio: z.string().trim().max(1000),
  phone: z.string().trim().max(30),
  rut: z.string().trim().max(12),
  comunas: z.array(z.enum(COMUNAS as [string, ...string[]])).max(15),
  equipment: z.array(z.string().max(40)).max(10),
});

export async function saveCleanerProfileAction(formData: FormData) {
  const me = await requireMe('cleaner');
  await act(async () => {
    const p = Profile.parse({
      bio: formData.get('bio') ?? '',
      phone: formData.get('phone') ?? '',
      rut: formData.get('rut') ?? '',
      comunas: formData.getAll('comunas').map(String),
      equipment: formData.getAll('equipment').map(String),
    });
    const rut = p.rut.replace(/\./g, '').toUpperCase();
    if (rut && !validRut(rut)) throw new z.ZodError([{ code: 'custom', path: ['rut'], message: 'RUT inválido', input: rut }]);
    // column-level grants + RLS restrict what a cleaner can change about themselves
    await asUser(getSql(), me.id, async (tx) => {
      await tx.query('update public.cleaner_profiles set bio = $2, comunas = $3, equipment = $4 where user_id = $1', [me.id, p.bio, p.comunas, p.equipment]);
      await tx.query('update public.profile_private set phone = $2, rut = $3 where user_id = $1', [me.id, p.phone || null, rut || null]);
    });
  }, '/app/perfil', 'Perfil actualizado');
}
