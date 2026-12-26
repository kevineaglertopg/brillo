'use server';

import { z } from 'zod';
import { CONDUCT_QUIZ, DomainError } from '@/core';
import { requireMe } from '@/lib/auth';
import { COMUNAS } from '@/lib/comunas';
import { getSql } from '@/lib/db/postgres';
import { asUser } from '@/lib/db/sql';
import { validRut } from '@/lib/rut';
import { act, deps } from '@/lib/server';
import { savePayoutAccount, type PayoutAccountInput } from '@/lib/services/payouts';
import { acceptConduct } from '@/lib/services/safety';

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
      await tx.query('update public.profile_private set phone = $2, rut = $3 where user_id = $1', [me.id, p.phone || null, rut || null]).catch((e: { code?: string; message?: string }) => {
        // one account per RUT, and RUTs removed for a proven theft can't sign up again (the reason is not revealed)
        if (e.code === '23505') throw new DomainError('Ese RUT ya está registrado en otra cuenta. Si es tuyo, escribe a Soporte.', 'conflict');
        if (String(e.message).includes('rut_blocked')) throw new DomainError('No podemos registrar este RUT. Escribe a Soporte.', 'forbidden');
        throw e;
      });
    });
  }, '/app/perfil', 'Perfil actualizado');
}

export async function savePayoutAccountAction(formData: FormData) {
  const me = await requireMe('cleaner');
  const f = (k: string) => String(formData.get(k) ?? '');
  await act(
    () => savePayoutAccount(deps(), me.id, { bank: f('bank'), accountType: f('accountType'), accountNumber: f('accountNumber') } as z.input<typeof PayoutAccountInput>),
    '/app/perfil',
    'Cuenta guardada',
  );
}

export async function acceptConductAction(formData: FormData) {
  const me = await requireMe('cleaner');
  const back = String(formData.get('back') ?? '');
  const target = /^\/app\/(reservas\/[0-9a-f-]{36}|trabajos|perfil)$/.test(back) ? back : '/app/perfil';
  await act(async () => {
    const answers = Object.fromEntries(CONDUCT_QUIZ.map((q) => [q.id, formData.get(`q_${q.id}`) as string | null]));
    await acceptConduct(deps(), me.id, {
      answers,
      conduct: formData.get('accept') === 'on',
      damage: formData.get('damage') === 'on',
      vetting: formData.get('vetting') === 'on',
    });
  }, target, 'Gracias. Ya puedes tomar trabajos.');
}
