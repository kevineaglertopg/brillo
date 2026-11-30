'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { DEV_COOKIE, devAuth } from '@/lib/auth';
import { getSql } from '@/lib/db/postgres';
import { asService } from '@/lib/db/sql';

const back = (msg: string, extra = '') => redirect(`/ingresar?error=${encodeURIComponent(msg)}${extra}`);

export async function devLogin(formData: FormData) {
  if (!devAuth()) back('Modo demo desactivado');
  const id = String(formData.get('userId') ?? '');
  const [u] = await asService(getSql(), (tx) => tx.query('select id from public.profiles where id = $1', [id]));
  if (!u) back('Usuario no encontrado');
  (await cookies()).set(DEV_COOKIE, id, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 7 });
  redirect('/app');
}

const Credentials = z.object({ email: z.string().email().max(120), password: z.string().min(8).max(72) });

export async function signIn(formData: FormData) {
  const parsed = Credentials.safeParse({ email: formData.get('email'), password: formData.get('password') });
  if (!parsed.success) back('Correo o contraseña inválidos');
  const { supabaseServer } = await import('@/lib/supabase/server');
  const { error } = await (await supabaseServer()).auth.signInWithPassword(parsed.data!);
  if (error) back('Correo o contraseña incorrectos');
  redirect('/app');
}

const SignUp = Credentials.extend({
  fullName: z.string().trim().min(2).max(120),
  role: z.enum(['client', 'cleaner']),
  terms: z.literal('on'),
});

export async function signUp(formData: FormData) {
  const parsed = SignUp.safeParse(Object.fromEntries(formData));
  if (!parsed.success) back('Completa todos los campos y acepta los términos (contraseña de al menos 8 caracteres)', '&registro=1');
  const { email, password, fullName, role } = parsed.data!;
  const origin = (await headers()).get('origin') ?? process.env.NEXT_PUBLIC_SITE_URL ?? '';
  const { supabaseServer } = await import('@/lib/supabase/server');
  const { error } = await (await supabaseServer()).auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, role, terms_version: '2026-12-borrador' }, emailRedirectTo: `${origin}/auth/callback` },
  });
  if (error) back('No pudimos crear la cuenta. ¿Ya estás registrado?', '&registro=1');
  redirect('/ingresar?ok=' + encodeURIComponent('Te enviamos un correo para confirmar tu cuenta.'));
}

export async function signOut() {
  if (devAuth()) (await cookies()).delete(DEV_COOKIE);
  else {
    const { supabaseServer } = await import('@/lib/supabase/server');
    await (await supabaseServer()).auth.signOut();
  }
  redirect('/');
}
